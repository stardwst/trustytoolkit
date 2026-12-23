import { boxAround, cornersOf, type Art, type Box, type Point } from "./art.ts"
import type { Line } from "./lines.ts"

/** As in PDF: `x' = ax + cy + e` and `y' = bx + dy + f`. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

/**
 * A page as people see it, turned and cropped, in points from its top left. `transform` leads there
 * from the coordinates that the PDF uses.
 */
export type Sheet = { width: number; height: number; transform: Matrix; lines: Line[] }

export type Kind = "signature" | "date"

export const apply = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
]

const invert = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const determinant = a * d - b * c
  return [
    d / determinant,
    -b / determinant,
    -c / determinant,
    a / determinant,
    (c * f - d * e) / determinant,
    (b * e - a * f) / determinant,
  ]
}

/** Does `first`, then `second`. */
const combine = (first: Matrix, second: Matrix): Matrix => {
  const [a, b, c, d] = first
  const [e, f] = apply(second, [first[4], first[5]])
  const [sa, sb, sc, sd] = second
  return [sa * a + sc * b, sb * a + sd * b, sa * c + sc * d, sb * c + sd * d, e, f]
}

/** Leads from where something is drawn to its place on the page, in the PDF's coordinates. */
export const matrixOf = (art: Art, box: Box, { transform }: Pick<Sheet, "transform">): Matrix => {
  const scale = box.width / art.box.width
  const placed: Matrix = [
    scale,
    0,
    0,
    scale,
    box.left - scale * art.box.left,
    box.top - scale * art.box.top,
  ]
  return combine(placed, invert(transform))
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), Math.max(low, high))

/** Keeps a box on its page. */
export const keepOn = (box: Box, { width, height }: Sheet): Box => ({
  ...box,
  left: clamp(box.left, 0, width - box.width),
  top: clamp(box.top, 0, height - box.height),
})

export const move = (box: Box, [x, y]: Point, sheet: Sheet): Box =>
  keepOn({ ...box, left: box.left + x, top: box.top + y }, sheet)

/** The least that can still be seen, and picked up again. */
const smallest = 12

/** Changes the width, and the height with it. The top left stays, and the page's edges are the limit. */
export const resize = (box: Box, width: number, sheet: Sheet): Box => {
  const ratio = box.height / box.width
  const widest = Math.min(sheet.width - box.left, (sheet.height - box.top) / ratio)
  const next = clamp(width, Math.min(smallest / Math.min(ratio, 1), widest), widest)
  return { ...box, width: next, height: next * ratio }
}

/** How much of the page's width something may take up at first. */
const room = { signature: [0.3, 0.09], date: [0.24, 0.032] } as const

/** The size that something would have if it were written on the page by hand. */
export const sizeOf = ({ box }: Art, kind: Kind, sheet: Sheet): Pick<Box, "width" | "height"> => {
  const [width, height] = room[kind]
  const scale = Math.min((width * sheet.width) / box.width, (height * sheet.width) / box.height)
  return { width: box.width * scale, height: box.height * scale }
}

export const placeAt = (
  [x, y]: Point,
  { width, height }: Pick<Box, "width" | "height">,
  sheet: Sheet,
): Box => keepOn({ left: x - width / 2, top: y - height / 2, width, height }, sheet)

const gap = 4

/** A box in the PDF's coordinates, as it is seen on the page. */
export const onSheet = (box: Box, { transform }: Pick<Sheet, "transform">): Box =>
  boxAround(cornersOf(box).map((corner) => apply(transform, corner)))

export const touch = (one: Box, other: Box): boolean =>
  one.left < other.left + other.width &&
  other.left < one.left + one.width &&
  one.top < other.top + other.height &&
  other.top < one.top + one.height

/** Moves a box below those that it would cover, as long as there is room on the page. */
export const clearOf = (box: Box, taken: readonly Box[], sheet: Sheet): Box => {
  const other = taken.find((candidate) => touch(box, candidate))
  if (other === undefined) return box
  const top = other.top + other.height + gap * 3
  return top + box.height > sheet.height ? box : clearOf({ ...box, top }, taken, sheet)
}

/**
 * Where a person would sign by a line of text: on the blank that it leaves, after its colon, or
 * above it, as with a name printed below a rule.
 */
export const placeBy = (
  { text, left, right, baseline, size, blank }: Line,
  { width, height }: Pick<Box, "width" | "height">,
  sheet: Sheet,
): Box => {
  const on = (start: number, bottom: number) =>
    keepOn({ left: start, top: bottom - height, width, height }, sheet)
  if (blank !== undefined) return on(blank + gap, baseline)
  const fits = right + gap + width <= sheet.width
  if (text.endsWith(":") && fits) return on(right + gap, baseline)
  return on(left, baseline - size - gap)
}

const farthest = 48

/** The text that is closest to a place, to tell people who can't see the page where that is. */
export const lineNear = (box: Box, lines: readonly Line[]): Line | undefined => {
  const distanceTo = ({ left, right, baseline, size }: Line): number => {
    const x = Math.max(left - (box.left + box.width), box.left - right, 0)
    const y = Math.max(baseline - size - (box.top + box.height), box.top - baseline, 0)
    return Math.hypot(x, y)
  }
  const [nearest] = lines
    .map((line) => ({ line, distance: distanceTo(line) }))
    .filter(({ distance }) => distance <= farthest)
    .toSorted((one, other) => one.distance - other.distance)
  return nearest?.line
}
