/** A picture as it is seen: upright, and with its rows from top to bottom. */
export type Picture = {
  width: number
  height: number
  /** Red, green, blue and alpha of each pixel. The colors aren't multiplied by alpha. */
  pixels: Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>
  /** How many bytes a row takes up, which can be more than its pixels need. */
  stride: number
  /** The ICC profile that says which colors the numbers stand for. Without one they are sRGB. */
  profile?: Uint8Array<ArrayBuffer>
  /** Date, place, camera and the like, as the TIFF structure inside Exif. */
  details?: Uint8Array<ArrayBuffer>
}

/** More takes 400 MB and as much again for the result, which few phones have to give. */
export const mostPixels = 100_000_000

/** Rows of a picture without the padding between them, as a copy. */
export const rowsOf = (
  { width, height, pixels, stride }: Picture,
  first: number,
  count: number,
): Uint8ClampedArray<ArrayBuffer> => {
  const rows = Math.min(count, height - first)
  const result = new Uint8ClampedArray(rows * width * 4)
  for (let row = 0; row < rows; row += 1) {
    const start = (first + row) * stride
    result.set(pixels.subarray(start, start + width * 4), row * width * 4)
  }
  return result
}

/** The profile, if it is for red, green and blue. One for gray or print would spoil the colors. */
export const rgbOnly = (profile: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> | undefined =>
  profile.length > 128 && String.fromCharCode(...profile.subarray(16, 20)) === "RGB "
    ? profile
    : undefined
