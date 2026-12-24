import { count, merge } from "./count.ts"
import { errorOf, quantize, type Counts } from "./quantize.ts"
import { mostColors } from "./write.ts"

/** Colors that are this close, on average, look the same. */
const unseen = 0.006
/** So much more error than with colors of its own is still worth a smaller file. */
const near = 1.1

/** Enough to tell what a picture needs, and little enough to keep for hundreds of them. */
const enough = 1 << 13

/** What to remember of a picture to choose the colors for all of them. */
export const survey = (picture: Uint32Array): Counts =>
  count(
    picture,
    Uint8Array.from(picture, (pixel) => (pixel === 0 ? 0 : 1)),
    enough,
  )

/**
 * One set of colors for all pictures, or `undefined` if each should get its own. Sharing makes the file
 * a lot smaller, as less changes from one picture to the next. It is only done where nobody sees it.
 */
export const choose = (surveys: Counts[]): number[] | undefined => {
  const all = merge(surveys)
  if (all.colors.length <= mostColors) return [...all.colors]
  const colors = quantize(all, mostColors)
  const fits = surveys.every((picture) => {
    const error = errorOf(picture, colors)
    return error <= unseen || error <= near * errorOf(picture, quantize(picture, mostColors))
  })
  return fits ? colors : undefined
}
