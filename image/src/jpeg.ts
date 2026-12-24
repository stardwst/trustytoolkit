type Segment = { marker: number; data: Uint8Array }

/** The parts of a JPG that come before its pixels. Stops where the file no longer makes sense. */
export const jpegSegments = function* (bytes: Uint8Array): Generator<Segment> {
  let start = 2
  while (start + 4 <= bytes.length && bytes[start] === 0xff) {
    const marker = bytes[start + 1] ?? 0
    // A marker may have any number of these in front of it.
    if (marker === 0xff) {
      start += 1
      continue
    }
    if (marker === 0xda) return
    const end = start + 2 + (((bytes[start + 2] ?? 0) << 8) | (bytes[start + 3] ?? 0))
    yield { marker, data: bytes.subarray(start + 4, end) }
    start = end
  }
}

/** These share their first digit with the ones that hold a picture's size. */
const others = new Set([0xc4, 0xc8, 0xcc])

/**
 * How many pixels in a row share one color, across as well as down: most phones save one for 2 by 2.
 * `1` also if they share it in only one of the two directions.
 */
export const chromaOf = (bytes: Uint8Array): 1 | 2 => {
  for (const { marker, data } of jpegSegments(bytes)) {
    if (marker < 0xc0 || marker > 0xcf || others.has(marker)) continue
    // Brightness comes first, and then two colors. Each takes three bytes.
    const [light = 0, blue = 0, red = 0] = [data[7], data[10], data[13]]
    const isHalf = (color: number) => light >> 4 > color >> 4 && (light & 15) > (color & 15)
    return data[5] === 3 && isHalf(blue) && isHalf(red) ? 2 : 1
  }
  return 1
}
