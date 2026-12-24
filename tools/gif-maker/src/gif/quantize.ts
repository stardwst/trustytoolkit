import { fromLab, toLab } from "./lab.ts"

/** The colors of a picture, each with how many pixels have it. */
export type Counts = { colors: Uint32Array; counts: Uint32Array }

/** Colors in Oklab, three numbers for each, with their weights. */
type Cloud = { places: Float32Array; weights: ArrayLike<number> }

const cloudOf = ({ colors, counts }: Counts): Cloud => {
  const places = new Float32Array(colors.length * 3)
  colors.forEach((color, index) => toLab(color, places, index * 3))
  return { places, weights: counts }
}

/** A part of the colors, from one place in the order up to another. */
type Box = { start: number; end: number; error: number; middle: [number, number, number] }

/** Which way the colors of a box are spread the most, found by following it a few times. */
const spread = (parts: number[]): [number, number, number] => {
  const [xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0] = parts
  let [x, y, z] = [xx + 1e-9, xy + 1e-9, xz + 1e-9]
  if (yy > xx && yy > zz) [x, y, z] = [xy, yy + 1e-9, yz]
  else if (zz > xx) [x, y, z] = [xz, yz, zz + 1e-9]
  for (let turn = 0; turn < 6; turn += 1) {
    const next = [xx * x + xy * y + xz * z, xy * x + yy * y + yz * z, xz * x + yz * y + zz * z]
    const length = Math.hypot(...next) || 1
    ;[x, y, z] = [next[0]! / length, next[1]! / length, next[2]! / length]
  }
  return [x, y, z]
}

/**
 * Starts with all colors in one box, and keeps cutting the one with the most error in two, across the
 * way its colors are spread, until there are enough.
 */
const divide = ({ places, weights }: Cloud, most: number): Float32Array => {
  const order = Uint32Array.from(weights, (_, index) => index)

  const measure = (start: number, end: number): Box & { parts: number[] } => {
    let [sum, l, a, b, ll, la, lb, aa, ab, bb] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    for (let at = start; at < end; at += 1) {
      const index = order[at]!
      const weight = weights[index]!
      const x = places[index * 3]!
      const y = places[index * 3 + 1]!
      const z = places[index * 3 + 2]!
      sum += weight
      l += x * weight
      a += y * weight
      b += z * weight
      ll += x * x * weight
      la += x * y * weight
      lb += x * z * weight
      aa += y * y * weight
      ab += y * z * weight
      bb += z * z * weight
    }
    const middle: Box["middle"] = [l / sum, a / sum, b / sum]
    const parts = [
      ll - l * middle[0],
      la - l * middle[1],
      lb - l * middle[2],
      aa - a * middle[1],
      ab - a * middle[2],
      bb - b * middle[2],
    ]
    const error = end - start > 1 ? parts[0]! + parts[3]! + parts[5]! : 0
    return { start, end, middle, parts, error }
  }

  const boxes = [measure(0, order.length)]
  while (boxes.length < most) {
    const largest = boxes.reduce((best, box) => (box.error > best.error ? box : best))
    if (largest.error <= 1e-9) break
    const { start, end, middle, parts } = largest
    const [x, y, z] = spread(parts)
    const limit = x * middle[0] + y * middle[1] + z * middle[2]
    let [from, to] = [start, end]
    while (from < to) {
      const index = order[from]!
      const along = x * places[index * 3]! + y * places[index * 3 + 1]! + z * places[index * 3 + 2]!
      if (along <= limit) from += 1
      else {
        to -= 1
        order[from] = order[to]!
        order[to] = index
      }
    }
    if (from === start || from === end) {
      // Only rounding makes them different.
      largest.error = 0
      continue
    }
    boxes[boxes.indexOf(largest)] = measure(start, from)
    boxes.push(measure(from, end))
  }
  return Float32Array.from(boxes.flatMap(({ middle }) => middle))
}

/** Moves each chosen color into the middle of those that are closest to it. */
const settle = ({ places, weights }: Cloud, chosen: Float32Array, rounds: number): Float32Array => {
  let centers = chosen
  for (let round = 0; round < rounds; round += 1) {
    const find = finder(centers)
    const sums = new Float64Array((centers.length / 3) * 4)
    for (let index = 0; index < weights.length; index += 1) {
      const [l, a, b] = [places[index * 3]!, places[index * 3 + 1]!, places[index * 3 + 2]!]
      const at = find(l, a, b) * 4
      const weight = weights[index]!
      sums[at]! += l * weight
      sums[at + 1]! += a * weight
      sums[at + 2]! += b * weight
      sums[at + 3]! += weight
    }
    centers = centers.map((value, at) => {
      const place = Math.floor(at / 3) * 4
      const weight = sums[place + 3]!
      return weight === 0 ? value : sums[place + (at % 3)]! / weight
    })
  }
  return centers
}

/** Finds which of a few colors is closest to another one. They are in Oklab, three numbers for each. */
const finder = (list: Float32Array) => {
  const count = list.length / 3
  // In the order of their lightness, the search can stop once that alone is too far away.
  const order = Array.from({ length: count }, (_, index) => index).toSorted(
    (one, other) => list[one * 3]! - list[other * 3]!,
  )
  const sorted = Float32Array.from(
    order.flatMap((index) => [...list.subarray(index * 3, index * 3 + 3)]),
  )
  const steps = 256
  // Where to begin for each lightness.
  const starts = new Uint8Array(steps + 1)
  for (let step = 0, at = 0; step <= steps; step += 1) {
    while (at < count - 1 && sorted[at * 3]! < step / steps) at += 1
    starts[step] = at
  }
  return (l: number, a: number, b: number): number => {
    let best = 0
    let distance = Infinity
    const start = starts[Math.min(steps, Math.max(0, Math.round(l * steps)))]!
    for (let at = start * 3; at < sorted.length; at += 3) {
      const light = sorted[at]! - l
      if (light > 0 && light * light >= distance) break
      const next = light * light + (sorted[at + 1]! - a) ** 2 + (sorted[at + 2]! - b) ** 2
      if (next < distance) [distance, best] = [next, at]
    }
    for (let at = start * 3 - 3; at >= 0; at -= 3) {
      const light = sorted[at]! - l
      if (light < 0 && light * light >= distance) break
      const next = light * light + (sorted[at + 1]! - a) ** 2 + (sorted[at + 2]! - b) ** 2
      if (next < distance) [distance, best] = [next, at]
    }
    return order[best / 3]!
  }
}

const refinements = 3

/** The colors that stand for all those of a picture with the least error that can be seen. */
export const quantize = (picture: Counts, most: number, rounds = refinements): number[] => {
  const cloud = cloudOf(picture)
  const centers = settle(cloud, divide(cloud, most), rounds)
  const colors = Array.from({ length: centers.length / 3 }, (_, index) =>
    fromLab(centers[index * 3]!, centers[index * 3 + 1]!, centers[index * 3 + 2]!),
  )
  return [...new Set(colors)]
}

/** How far the colors of a picture are, on average, from those that would stand for them. */
export const errorOf = (picture: Counts, colors: readonly number[]): number => {
  const { places, weights } = cloudOf(picture)
  const list = listOf(colors)
  const find = finder(list)
  let [sum, total] = [0, 0]
  for (let at = 0; at < weights.length; at += 1) {
    const [l, a, b] = [places[at * 3]!, places[at * 3 + 1]!, places[at * 3 + 2]!]
    const best = find(l, a, b) * 3
    const weight = weights[at]!
    sum += Math.hypot(list[best]! - l, list[best + 1]! - a, list[best + 2]! - b) * weight
    total += weight
  }
  return total === 0 ? 0 : sum / total
}

const listOf = (colors: readonly number[]): Float32Array => {
  const list = new Float32Array(colors.length * 3)
  colors.forEach((color, index) => toLab(color, list, index * 3))
  return list
}

/** What was found for each color there is. A byte for each of them takes 16 MB, once. */
let known: Uint8Array | undefined

/** Finds the closest of the colors. Only one of these can be in use at a time, as they share a memory. */
export const matcher = (colors: readonly number[]) => {
  const find = finder(listOf(colors))
  const lab = new Float32Array(3)
  const found = (known ??= new Uint8Array(1 << 24)).fill(0)
  /** Counted from 1, as 0 is for no color. */
  return (color: number): number => {
    const last = found[color]!
    if (last !== 0) return last
    toLab(color, lab, 0)
    const index = find(lab[0]!, lab[1]!, lab[2]!) + 1
    found[color] = index
    return index
  }
}
