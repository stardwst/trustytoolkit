import { MakeError } from "../failure.ts"
import type { Format } from "../inspect.ts"
import { find, type Bytes } from "./bytes.ts"
import { splitJpeg } from "./formats/jpeg.ts"
import { splitPng } from "./formats/png.ts"
import { isVeiled as isVeiledWebp, splitWebp } from "./formats/webp.ts"
import { rebuild } from "./rebuild.ts"
import { Refusal } from "./split.ts"

/**
 * The rule for all of this: a value that some browser reads to decide how the picture looks is kept in
 * the smallest form that keeps every browser's look. Everything else goes. Browsers don't agree on
 * values that are wrong or in the wrong place, so these stay as wrong as they were, but by a value that
 * is the same for all files:
 *
 * - PNG, unused bits of a see-through gray: whether any is set.
 * - PNG, a see-through color or list that is too long: that it is, and the next one that isn't.
 * - PNG, gAMA: the number. cHRM: the numbers next to gAMA alone, and next to a profile zeros if they
 *   can't be, or differ from an sRGB in between. mDCV and cLLI: one number for the brightest spot, as cLLI.
 * - PNG, colors in the list that no pixel has: how many there are.
 * - PNG, colors under see-through parts: nothing, unless browsers don't agree on what is see-through.
 * - PNG, an iCCP: whether its name has 80 letters, its sum is wrong, or no browser goes by it.
 * - PNG, an sRGB that doesn't exist: that it doesn't.
 * - PNG, the order of iCCP, sRGB, gAMA and cHRM, and what is in front of PLTE.
 * - JPG and PNG, EXIF that is wrong or there twice: the way up in each browser.
 * - JPG, more pixels to the inch in the EXIF: the size that it is shown at.
 * - JPG, a color profile in parts that are miscounted: which browsers find it.
 * - JPG and PNG, the resolution for printing, which no browser reads: the closest of the usual ones.
 * - WebP, a color profile: whether it is in front of the pixels.
 * - Color profile, its length, version, mark, use, white and kind: whether each is wrong.
 * - Color profile, the parts that some browser reads. Of others, only that one can't be read.
 * - Color profile, one for another kind of numbers: that there is one, with common colors.
 * - Color profile, each part: whether it can't be read, and whether its size is too small or too big.
 *
 * If no file can keep every look, it is refused. `odd.ts` has such files, for the specs and for an E2E test that compares them in browsers.
 */
const splitters = { jpeg: splitJpeg, png: splitPng, webp: splitWebp }

/**
 * The same picture, bit for bit, in a file that says nothing else: not where and when it was taken,
 * with what, or whose screen its colors are for, and with no other picture or video in it. Colors, the
 * resolution and the way it is turned stay. The last is what browsers go by: a note that all of them
 * pass over isn't kept, such as a PNG's with a wrong checksum.
 *
 * `undefined` if not every byte can be accounted for, though the picture may still open. Such a file
 * can't be handed back, only what is made anew from its pixels. That isn't done for one that browsers
 * show in different ways, as nearly every damaged PNG is: it throws a `MakeError`, and so does one that
 * is too big for this device.
 */
export const clean = async (bytes: Uint8Array, format: Format): Promise<Bytes | undefined> => {
  try {
    return (await rebuild(bytes, splitters[format])).bytes
  } catch (error) {
    const refusal = error instanceof Refusal ? error : undefined
    if (refusal?.problem === "device") throw new MakeError("device")
    if (format === "png" || refusal?.unclear) throw new MakeError("metadata")
    return undefined
  }
}

/**
 * Whether colors can still be under parts of a clean picture that are see-through, where nobody sees
 * them. They are taken out of a PNG, but not out of a WebP, which would have to be written anew.
 */
export const isVeiled = (bytes: Uint8Array, format: Format): boolean =>
  format === "webp" && isVeiledWebp(bytes)

/** Where the notes of a JPG end and its pixels start. */
const pixelsAt = (bytes: Uint8Array): number => {
  let at = 2
  while (bytes[at] === 0xff && bytes[at + 1] !== 0xda && at + 4 <= bytes.length) {
    at += 2 + (((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0))
  }
  return at
}

/**
 * Whether a JPG has a second picture that says how much brighter it can get on an HDR screen. No tool
 * keeps that one. Its own notes name it, in the way of Android or of Apple.
 */
export const isBrighter = (bytes: Uint8Array, format: Format): boolean => {
  if (format !== "jpeg") return false
  // Pixels never hold this, so it is where another picture starts.
  const second = find(bytes, "\u00ff\u00d8\u00ff", pixelsAt(bytes))
  return second !== -1 && ["hdrgm:", "HDRGainMap"].some((name) => find(bytes, name, second) !== -1)
}
