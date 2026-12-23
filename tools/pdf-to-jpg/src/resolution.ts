export type Quality = "normal" | "high"

/** Dots per inch. Text is easy to read at 150, and 300 is what print shops ask for. */
export const resolutions: Record<Quality, number> = { normal: 150, high: 300 }

/** Points per inch, which is how PDFs measure. */
const points = 72
/** Beyond this, phones run out of memory or hand back an empty picture. */
const mostPixels = 16_000_000
const longestSide = 16_000

type Size = { width: number; height: number }

/**
 * How much to enlarge a page, given its size in points. `reduced` tells that the page is so big
 * that it gets fewer dots per inch than asked for.
 */
export const scaleFor = (
  { width, height }: Size,
  quality: Quality,
): { scale: number; reduced: boolean } => {
  const wanted = resolutions[quality] / points
  const most = Math.min(
    Math.sqrt(mostPixels / (width * height)),
    longestSide / Math.max(width, height),
  )
  return { scale: Math.min(wanted, most), reduced: most < wanted }
}

/** Where the JFIF header keeps the unit of the density, and then the density itself, twice. */
const unitAt = 13
const perInch = 1

/** Notes the resolution in a JPEG, so that it prints at the size of its page. */
export const withResolution = (
  jpeg: Uint8Array<ArrayBuffer>,
  resolution: number,
): Uint8Array<ArrayBuffer> => {
  const isJfif = String.fromCharCode(...jpeg.subarray(6, 10)) === "JFIF"
  if (!isJfif) return jpeg
  const noted = jpeg.slice()
  const density = [resolution >> 8, resolution & 0xff]
  noted.set([perInch, ...density, ...density], unitAt)
  return noted
}
