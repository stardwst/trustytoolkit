import { kinds, type Barcode, type Type } from "./encode.ts"
import { deep, glyph, wide, type Point } from "./glyphs.ts"

export type Bar = { x: number; y: number; width: number; height: number }

/** A barcode with its light edges, in modules. Bars lie on whole ones, or on halves in an ITF-14. Strokes are the text under it. */
export type Drawing = {
  width: number
  height: number
  bars: Bar[]
  strokes: Point[][]
  /** How thick the strokes are. */
  weight: number
}

/** Light above and below, for a code that ends up on a dark ground. */
const edge = 4
/** How far a letter is from the next one, and how much larger it is than its points. */
const advance = 7
const size = 1.25
/** How far the outer and middle bars of an EAN reach down beside its digits. */
const longer = 5
/** An ITF-14 has a frame, so that a scanner that is held askew can't take a part for the whole. */
const frame = 5

/**
 * At the usual size, 22.85 mm for shops, 18.23 mm for an EAN-8 and 31.75 mm for boxes, or a little more.
 * A long code needs higher bars.
 */
const heights: Record<Type, number> = {
  code128: 50,
  ean13: 70,
  upca: 70,
  ean8: 56,
  code39: 50,
  itf14: 65,
}

/** Texts under a code, each with the module it begins at. */
type Group = { text: string; at: number }

const groups: Partial<Record<Type, (text: string) => Group[]>> = {
  ean13: (text) => [
    { text: text.slice(0, 1), at: -8 },
    { text: text.slice(1, 7), at: 3 },
    { text: text.slice(7), at: 50 },
  ],
  upca: (text) => [
    { text: text.slice(0, 1), at: -8 },
    { text: text.slice(1, 6), at: 10 },
    { text: text.slice(6, 11), at: 50 },
    { text: text.slice(11), at: 96 },
  ],
  ean8: (text) => [
    { text: text.slice(0, 4), at: 3 },
    { text: text.slice(4), at: 36 },
  ],
}

/** Whether the bar at a module has no digit under it. */
const isLong = (type: Type, at: number, length: number): boolean => {
  if (!(type in groups)) return false
  // The first and last digit of a UPC-A stand beside the code, and their bars are long.
  const side = type === "upca" ? 10 : 3
  return at < side || at >= length - side || Math.abs(at - (length - 1) / 2) <= 2
}

const runs = (modules: string, signs: number): { at: number; length: number }[] =>
  Array.from(modules.matchAll(/1+/g), ({ 0: run, index }) => ({
    at: index / signs,
    length: run.length / signs,
  }))

const write = (text: string, x: number, y: number, share = 1): Point[][] =>
  Array.from(text).flatMap((letter, index) => {
    const left = x + (index * advance + (advance - wide * size) / 2) * share
    return glyph(letter).map((stroke) =>
      stroke.map(
        ([right, down]) => [left + right * size * share, y + down * size * share] as const,
      ),
    )
  })

const framed = ({ width, height }: Pick<Bar, "width" | "height">): Bar[] => [
  { x: 0, y: edge, width, height: frame },
  { x: 0, y: edge + height - frame, width, height: frame },
  { x: 0, y: edge, width: frame, height },
  { x: width - frame, y: edge, width: frame, height },
]

export const layOut = ({ type, text, modules }: Barcode, labelled: boolean): Drawing => {
  const [left, right] = kinds[type].quiet
  const { signs } = kinds[type]
  const length = modules.length / signs
  const border = type === "itf14" ? frame : 0
  const start = left + border
  const width = start + length + right + border
  const top = edge + border
  const high = Math.max(heights[type], Math.ceil(length * 0.15))
  const bars = runs(modules, signs).map(({ at, length: run }) => ({
    x: start + at,
    y: top,
    width: run,
    height: high + (labelled && isLong(type, at, length) ? longer : 0),
  }))
  const box = border === 0 ? [] : framed({ width, height: high + border * 2 })
  const bottom = top + high + border
  if (!labelled) {
    return { width, height: bottom + edge, bars: [...bars, ...box], strokes: [], weight: 0 }
  }

  const line = bottom + 2
  // Many digits take less room in the code than under it.
  const share = Math.min(1, (length + left + right - 4) / (text.length * advance))
  const middle = start + (length - text.length * advance * share) / 2
  const strokes =
    groups[type]?.(text).flatMap((group) => write(group.text, start + group.at, line)) ??
    write(text, middle, line, share)
  // Only letters such as g need the room below the line, but the picture shouldn't jump with them.
  const depth = "digits" in kinds[type] ? 6 : deep
  const height = Math.ceil(line + depth * size) + edge
  return { width, height, bars: [...bars, ...box], strokes, weight: 1.1 * share }
}
