import { count, merge } from "./count.ts"
import { distances, quantize, type Counts } from "./quantize.ts"
import { mostColors } from "./write.ts"

/** Colors that are this close look the same. The differences are in Oklab. */
const same = 0.004
/** This is hard to see even next to each other, as in a gradient. */
const unseen = 0.012
/** So much more than with colors of its own is still worth a smaller file. */
const near = 1.1
/** Fewer pixels than this share of a picture don't decide how all of it is stored. */
const handful = 0.001

/** Enough to tell what a picture needs, and little enough to keep for hundreds of them. */
const enough = 1 << 13

/** What to remember of a picture to choose the colors for all of them. */
export type Survey = Counts & {
  /** Whether something in it is see-through. */
  clear: boolean
}

export const survey = (picture: Uint32Array): Survey => ({
  ...count(
    picture,
    Uint8Array.from(picture, (pixel) => (pixel === 0 ? 0 : 1)),
    enough,
  ),
  clear: picture.includes(0),
})

/** Below this are 95% of the pixels. */
const nearlyAll = (values: { value: number; count: number }[]): number => {
  const total = values.reduce((sum, { count: pixels }) => sum + pixels, 0)
  let seen = 0
  const sorted = values.toSorted((one, other) => one.value - other.value)
  return sorted.find(({ count: pixels }) => (seen += pixels) >= total * 0.95)?.value ?? 0
}

/**
 * Whether a picture looks about as good with these colors as with its own. Only the pixels that get
 * another color count, as an even background would hide what happens to a photo on it.
 */
const suits = (picture: Counts, colors: readonly number[]): boolean => {
  const { counts } = picture
  const shared = distances(picture, colors)
  const off = [...counts.keys()].filter((at) => shared[at]! > same)
  const pixels = counts.reduce((sum, next) => sum + next, 0)
  if (off.reduce((sum, at) => sum + counts[at]!, 0) <= pixels * handful) return true
  const typical = (list: Float32Array) =>
    nearlyAll(off.map((at) => ({ value: list[at]!, count: counts[at]! })))
  const error = typical(shared)
  if (error <= unseen) return true
  if (counts.length <= mostColors) return false
  return error <= near * typical(distances(picture, quantize(picture, mostColors)))
}

export type Choice = {
  /** One set of colors for all pictures, or `undefined` if each gets its own. */
  colors: number[] | undefined
  /** Whether that is right with mixed dots too. If not, it takes a try. */
  settled: boolean
}

/**
 * Sharing colors makes the file a lot smaller, as less changes from one picture to the next. It is done
 * where nobody sees it. If something is see-through, it is always done: what is behind has to be drawn
 * again and again there, and would flicker if its colors changed.
 */
export const choose = (surveys: Survey[]): Choice => {
  const all = merge(surveys)
  if (all.colors.length <= mostColors) return { colors: [...all.colors], settled: true }
  const colors = quantize(all, mostColors)
  if (surveys.some(({ clear }) => clear)) return { colors, settled: true }
  return surveys.every((picture) => suits(picture, colors))
    ? { colors, settled: false }
    : { colors: undefined, settled: true }
}
