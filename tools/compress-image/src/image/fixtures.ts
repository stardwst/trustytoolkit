/** Small files put together by hand for the specs, with just the parts that they look at. */
export type Bytes = Uint8Array<ArrayBuffer>

export const ascii = (text: string): Bytes => Uint8Array.from(text, (char) => char.charCodeAt(0))

export const concat = (...parts: (Uint8Array | string | number[])[]): Bytes =>
  Uint8Array.from(
    parts.flatMap((part) => Array.from(typeof part === "string" ? ascii(part) : part)),
  )

/** Metadata with an orientation, and with a place that nobody else should learn. */
export const exif = (orientation: number): Bytes =>
  concat(
    [0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0],
    [0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0],
    [0, 0, 0, 0],
    "52.2297 N 21.0122 E",
  )

const segment = (marker: number, data: Uint8Array | string): Bytes =>
  concat([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255], data)

/** Two scans, as progressive files have. The second has an escaped byte and a restart marker. */
export const jpeg = ({ orientation = 1, after = "" } = {}): Bytes =>
  concat(
    [0xff, 0xd8],
    segment(0xe0, "JFIF\0rest"),
    segment(0xe1, concat("Exif\0\0", exif(orientation))),
    segment(0xe1, "http://ns.adobe.com/xap/1.0/\0<gps/>"),
    segment(0xe2, "ICC_PROFILE\0P3"),
    segment(0xe2, "MPF\0second picture"),
    segment(0xfe, "made by"),
    segment(0xdb, "table"),
    segment(0xda, "scan"),
    [1, 2, 3],
    segment(0xda, "scan"),
    [4, 0xff, 0, 5, 0xff, 0xd0, 6],
    [0xff, 0xd9],
    after,
  )

const four = (value: number, little = false): number[] => {
  const bytes = [24, 16, 8, 0].map((shift) => (value >>> shift) & 255)
  return little ? bytes.toReversed() : bytes
}

/** The checksums are left out, as nothing here reads them. */
export const png = (chunks: [string, Uint8Array | string][] = [], color = 6): Bytes =>
  concat(
    [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10],
    ...[
      ["IHDR", Uint8Array.of(0, 0, 0, 1, 0, 0, 0, 1, 8, color, 0, 0, 0)] as const,
      ...chunks,
      ["IDAT", "pixels"] as const,
      ["IEND", ""] as const,
    ].map(([name, data]) => concat(four(data.length), name, data, four(0))),
  )

export const webp = (...chunks: [string, Uint8Array | string][]): Bytes => {
  const body = concat(
    "WEBP",
    ...chunks.map(([name, data]) =>
      concat(name, four(data.length, true), data, data.length % 2 ? [0] : []),
    ),
  )
  return concat("RIFF", four(body.length, true), body)
}
