import type { Size, Strip } from "@trustytoolkit/image/pixels"

import type { Point } from "./point.ts"

/** A color of the picture, and a pixel that has it. */
export type Spot = Point & { color: number }

/** A color that many pixels may have, and the first of them. */
type Shade = Spot & { count: number }

/** Lightness, and how green to red and blue to yellow, so that a distance is what people see. */
type Lab = readonly [number, number, number]

type Group = { center: Lab; weight: number }

/** A color of the list. `shade` is there if a pixel for it was already found. */
type Main = Group & { shade: Shade }

const enough = 60_000
const most = 8
/** Closer than this, two colors of a photo would look like the same one twice. */
const alike = 0.09
/** Closer than this, people can't tell two areas apart that are each filled with one color. */
const same = 0.021
const rounds = 12
/** Fewer pixels than this share are a detail, not a main color. */
const least = 0.004
/** A color between two others is only the soft edge where they meet, unless it has more than this. */
const edge = 0.05

const linear = Array.from({ length: 256 }, (_, value) => {
  const share = value / 255
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
})

/** Oklab makes too much of the steps next to black. This is how its author corrects that. */
const evened = (light: number): number => {
  const [low, bend, scale] = [0.206, 0.03, 1.206 / 1.03]
  const part = scale * light - low
  return (part + Math.sqrt(part ** 2 + 4 * bend * scale * light)) / 2
}

/** Oklab, by Björn Ottosson. */
const toLab = (color: number): Lab => {
  const red = linear[color >> 16] ?? 0
  const green = linear[(color >> 8) & 255] ?? 0
  const blue = linear[color & 255] ?? 0
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue)
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue)
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue)
  return [
    evened(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s),
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** `Map.groupBy`, which Safari before 17.4 doesn't have. */
const collect = <Key, Value>(values: Value[], keyOf: (value: Value) => Key): Map<Key, Value[]> => {
  const groups = new Map<Key, Value[]>()
  for (const value of values) {
    const key = keyOf(value)
    const members = groups.get(key)
    if (members) members.push(value)
    else groups.set(key, [value])
  }
  return groups
}

const between = (one: Lab, other: Lab): number =>
  Math.sqrt((one[0] - other[0]) ** 2 + (one[1] - other[1]) ** 2 + (one[2] - other[2]) ** 2)

/** A number from 0 up to `length` for each row. They are spread evenly and never come in a rhythm. */
const spread = (index: number, by: number, length: number): number =>
  Math.floor(((index * by) % 1) * length)

/**
 * Looks at pixels spread over the picture, and leaves out those that are mostly see-through. Each step
 * down and across is a little off, as stripes with the same rhythm would hide a color otherwise.
 */
export const shadesIn = (strips: Iterable<Strip>, { width, height }: Size): Shade[] => {
  const step = Math.max(1, Math.ceil(Math.sqrt((width * height) / enough)))
  const shades = new Map<number, Shade>()
  for (const { top, height: rows, data } of strips) {
    for (let row = 0; row < rows; row += 1) {
      const index = Math.floor((top + row) / step)
      if (index * step + spread(index, 0.7549, step) !== top + row) continue
      for (let left = spread(index, 0.5698, step); left < width; left += step) {
        const at = (row * width + left) * 4
        const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(at, at + 4)
        if (alpha < 128) continue
        const color = (red << 16) | (green << 8) | blue
        const shade = shades.get(color)
        if (shade) shade.count += 1
        else shades.set(color, { color, count: 1, left, top: top + row })
      }
    }
  }
  return [...shades.values()]
}

const middle = (groups: Group[]): Group => {
  const weight = groups.reduce((sum, group) => sum + group.weight, 0)
  const along = (axis: 0 | 1 | 2) =>
    groups.reduce((sum, group) => sum + group.center[axis] * group.weight, 0) / weight
  return { center: [along(0), along(1), along(2)], weight }
}

/** Puts shades that are nearly the same together, as a photo has tens of thousands. */
const gather = (shades: Shade[]): Group[] => {
  const cells = collect(shades, ({ color }) => color & 0xf8f8f8)
  return [...cells.values()].map((cell) =>
    middle(cell.map(({ color, count }) => ({ center: toLab(color), weight: count }))),
  )
}

const nearest = (centers: Lab[], color: Lab): number => {
  let best = 0
  let distance = Infinity
  centers.forEach((center, index) => {
    const next = between(center, color)
    if (next < distance) [best, distance] = [index, next]
  })
  return best
}

/** Starts with the most common color, then takes what is far from those it has and not too rare. */
const begin = (cells: Group[]): Lab[] => {
  const first = cells.reduce((best, cell) => (cell.weight > best.weight ? cell : best))
  const centers = [first.center]
  const far = cells.map(({ center }) => between(center, first.center))
  while (centers.length < Math.min(most, cells.length)) {
    const scores = cells.map(({ weight }, index) => Math.sqrt(weight) * (far[index] ?? 0) ** 2)
    const next = cells[scores.indexOf(Math.max(...scores))]
    if (next === undefined) break
    centers.push(next.center)
    cells.forEach(({ center }, index) => {
      far[index] = Math.min(far[index] ?? 0, between(center, next.center))
    })
  }
  return centers
}

/** Moves each center into the middle of the colors that are closest to it, until that is settled. */
const settle = (cells: Group[], start: Lab[]): Group[] => {
  let groups: Group[] = start.map((center) => ({ center, weight: 1 }))
  for (let round = 0; round < rounds; round += 1) {
    const centers = groups.map(({ center }) => center)
    const parts = collect(cells, ({ center }) => nearest(centers, center))
    groups = [...parts.values()].map(middle)
  }
  return groups
}

/** The two closest groups, if they are closer than `limit`. */
const closest = <Kind extends Group>(groups: Kind[], limit: number): [Kind, Kind] | undefined => {
  let pair: [Kind, Kind] | undefined
  let distance = limit
  groups.forEach((one, index) =>
    groups.slice(index + 1).forEach((other) => {
      const next = between(one.center, other.center)
      if (next < distance) [pair, distance] = [[one, other], next]
    }),
  )
  return pair
}

/** Joins the two closest groups until no two look alike. */
const join = (groups: Group[]): Group[] => {
  const pair = closest(groups, alike)
  if (pair === undefined) return groups
  return join([...groups.filter((group) => !pair.includes(group)), middle(pair)])
}

/** The same for colors of the list, where the more common one stays as it is, until all fit. */
const reduce = (mains: Main[]): Main[] => {
  const pair = closest(mains, mains.length > most ? Infinity : same)
  if (pair === undefined) return mains
  const [one, other] = pair
  const kept = one.weight >= other.weight ? one : other
  const weight = one.weight + other.weight
  return reduce([...mains.filter((main) => !pair.includes(main)), { ...kept, weight }])
}

type Placed = { shade: Shade; lab: Lab }

/**
 * Colors that areas are filled with, as in a logo or a screenshot: many pixels have exactly this one, and
 * more than have all others that look the same. In a photo, each of those has a few.
 */
const fills = (shades: Placed[], total: number): Main[] => {
  const common = shades.filter(({ shade }) => shade.count >= Math.max(total * least, 10))
  return common
    .filter(({ shade, lab }) => {
      const near = shades.reduce(
        (sum, other) => sum + (between(lab, other.lab) < same ? other.shade.count : 0),
        0,
      )
      return shade.count >= near / 2
    })
    .map(({ shade, lab }) => ({ shade, center: lab, weight: shade.count }))
}

/** One that is really there: what most have, or else what is closest to the middle. */
const typical = (shades: Shade[], { center, weight }: Group): Shade | undefined => {
  const [first] = shades
  if (first === undefined) return undefined
  const common = shades.reduce((best, shade) => (shade.count > best.count ? shade : best), first)
  if (common.count > weight / 10) return common
  const distances = shades.map(({ color }) => between(toLab(color), center))
  return shades[distances.indexOf(distances.reduce((best, next) => Math.min(best, next)))]
}

/** The colors of a photo, or of what isn't filled evenly: middles of shades that are close together. */
const blends = (shades: Shade[]): Main[] => {
  if (shades.length === 0) return []
  const cells = gather(shades)
  const groups = join(settle(cells, begin(cells)))
  const centers = groups.map(({ center }) => center)
  const parts = collect(shades, ({ color }) => nearest(centers, toLab(color)))
  return groups.flatMap((group, index) => {
    const shade = typical(parts.get(index) ?? [], group)
    return shade ? [{ ...group, shade }] : []
  })
}

const mix = (one: number, other: number, share: number): number =>
  [16, 8, 0].reduce((color, shift) => {
    const [from, to] = [(one >> shift) & 255, (other >> shift) & 255]
    return color | (Math.round(from + (to - from) * share) << shift)
  }, 0)

/** Whether a color lies between two of the fills, as the pixels of a smooth edge do. */
const isBetween = ({ shade }: Main, flat: Main[]): boolean => {
  const lab = toLab(shade.color)
  return flat.some((one, index) =>
    flat
      .slice(index + 1)
      .some((other) =>
        [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].some(
          (share) =>
            between(lab, toLab(mix(one.shade.color, other.shade.color, share))) < alike / 2,
        ),
      ),
  )
}

/** The colors that make up a picture, the most common first. Each comes with a pixel that has it. */
export const mainColors = (shades: Shade[]): Spot[] => {
  const total = shades.reduce((sum, { count }) => sum + count, 0)
  const placed = shades.map((shade) => ({ shade, lab: toLab(shade.color) }))
  const flat = fills(placed, total)
  const centers = flat.map(({ center }) => center)
  const rest: Shade[] = []
  for (const { shade, lab } of placed) {
    const main = flat[nearest(centers, lab)]
    if (main === undefined || between(main.center, lab) >= alike) rest.push(shade)
    else if (main.shade !== shade) main.weight += shade.count
  }
  const mixed = blends(rest).filter(
    (main) =>
      main.weight >= total * least && (main.weight >= total * edge || !isBetween(main, flat)),
  )
  return reduce([...flat, ...mixed])
    .toSorted((one, other) => other.weight - one.weight)
    .map(({ shade: { color, left, top } }) => ({ color, left, top }))
}
