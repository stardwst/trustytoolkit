import type { Bytes, Orientation, Picture } from "./picture.ts"

const marker = {
  firstRestart: 0xd0,
  lastRestart: 0xd7,
  start: 0xd8,
  end: 0xd9,
  scan: 0xda,
  jfif: 0xe0,
  exif: 0xe1,
  profile: 0xe2,
  adobe: 0xee,
  lastApp: 0xef,
  comment: 0xfe,
} as const

/** Baseline, extended and progressive: the kinds that both browsers and PDFs can show. */
const usualFrames = new Set([0xc0, 0xc1, 0xc2])
const otherFrames = new Set([0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

type Segment = { code: number; start: number; end: number }

const isRestart = (code: number) => code >= marker.firstRestart && code <= marker.lastRestart

/** Where the compressed pixels that begin at `from` end: at the next real marker. */
const endOfScan = (bytes: Uint8Array, from: number): number => {
  let at = bytes.indexOf(0xff, from)
  while (at !== -1 && at + 1 < bytes.length) {
    const next = bytes[at + 1] ?? 0
    if (next !== 0 && next !== 0xff && !isRestart(next)) return at
    at = bytes.indexOf(0xff, at + (next === 0xff ? 1 : 2))
  }
  return bytes.length
}

/** The parts of the first image in the file, without what a phone may have put after it. */
const segmentsOf = (bytes: Uint8Array): Segment[] => {
  const segments: Segment[] = []
  let at = 2
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return segments
    const code = bytes[at + 1] ?? 0
    if (code === marker.end) return segments
    if (code === 0xff) {
      at += 1
      continue
    }
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0)
    const end = code === marker.scan ? endOfScan(bytes, at + 2 + length) : at + 2 + length
    if (length < 2 || end > bytes.length) return segments
    segments.push({ code, start: at, end })
    at = end
  }
  return segments
}

/** Whether the image goes on to its end. Some browsers show a cut one anyway, with a gray part. */
export const isWholeJpeg = (bytes: Uint8Array): boolean => {
  const end = segmentsOf(bytes).at(-1)?.end
  return end !== undefined && bytes[end] === 0xff && bytes[end + 1] === marker.end
}

const startsWith = (bytes: Uint8Array, name: string): boolean =>
  [...name].every((letter, index) => bytes[index] === letter.charCodeAt(0))

const isAdobe = (content: Uint8Array) => startsWith(content, "Adobe")

const orientationTag = 0x0112

const isOrientation = (value: number): value is Orientation => value >= 1 && value <= 8

/** Reads which way up a photo is from its Exif data, which is laid out as a TIFF file. */
export const orientationOf = (tiff: Uint8Array | undefined): Orientation => {
  if (tiff === undefined) return 1
  try {
    const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
    const little = view.getUint16(0) === 0x4949
    const directory = view.getUint32(4, little)
    const count = view.getUint16(directory, little)
    for (let index = 0; index < count; index += 1) {
      const entry = directory + 2 + index * 12
      if (view.getUint16(entry, little) === orientationTag) {
        const value = view.getUint16(entry + 8, little)
        return isOrientation(value) ? value : 1
      }
    }
  } catch {
    // It is cut off. The image itself may well be fine.
  }
  return 1
}

const profileName = "ICC_PROFILE\0"
const profileSpaces = { gray: "GRAY", rgb: "RGB ", cmyk: "CMYK" } as const

/** Whether a color profile is for images of this kind. A PDF with the wrong one may not open. */
export const suits = (profile: Uint8Array, space: keyof typeof profileSpaces): boolean =>
  profile.length > 128 && startsWith(profile.subarray(16), profileSpaces[space])

/** The colors a camera means, such as the vivid ones of an iPhone. A long one comes in pieces. */
const profileOf = (parts: Uint8Array[]): Bytes | undefined => {
  const head = profileName.length + 2
  const pieces = parts
    .filter((part) => startsWith(part, profileName))
    .toSorted((a, b) => (a[head - 2] ?? 0) - (b[head - 2] ?? 0))
  if (pieces.length === 0 || pieces.length !== pieces[0]?.[head - 1]) return undefined
  const profile = new Uint8Array(pieces.reduce((size, piece) => size + piece.length - head, 0))
  let at = 0
  for (const piece of pieces) {
    profile.set(piece.subarray(head), at)
    at += piece.length - head
  }
  return profile
}

const spaces = new Map([
  [1, "gray"],
  [3, "rgb"],
  [4, "cmyk"],
] as const)

/**
 * Takes a JPEG as it is, so that it loses no quality. What isn't needed to show it stays out of the
 * PDF: the place it was taken, a comment, or the short video some phones add. `undefined` if a PDF
 * can't hold this kind.
 */
export const readJpeg = (bytes: Bytes): Picture | undefined => {
  const segments = segmentsOf(bytes)
  const contentOf = ({ start, end }: Segment) => bytes.subarray(start + 4, end)
  const all = (code: number) => segments.filter((segment) => segment.code === code).map(contentOf)

  if (segments.some(({ code }) => otherFrames.has(code))) return undefined
  const frame = segments.find(({ code }) => usualFrames.has(code))
  const hasPixels = segments.some(({ code }) => code === marker.scan)
  if (frame === undefined || !hasPixels) return undefined

  const [bits = 0, h1 = 0, h2 = 0, w1 = 0, w2 = 0, channels = 0] = contentOf(frame)
  const width = (w1 << 8) | w2
  const height = (h1 << 8) | h2
  const space = spaces.get(channels as 1 | 3 | 4)
  if (bits !== 8 || width === 0 || height === 0 || space === undefined) return undefined

  const kept = segments.filter((segment) => {
    const { code } = segment
    if (code === marker.jfif) return startsWith(contentOf(segment), "JFIF\0")
    if (code === marker.adobe) return isAdobe(contentOf(segment))
    return code !== marker.comment && (code < marker.jfif || code > marker.lastApp)
  })
  const profile = profileOf(all(marker.profile))

  return {
    width,
    height,
    // The TIFF file comes after "Exif\0\0".
    orientation: orientationOf(
      all(marker.exif)
        .find((part) => startsWith(part, "Exif\0\0"))
        ?.subarray(6),
    ),
    bits,
    color: {
      space,
      ...(profile && suits(profile, space) ? { profile: { data: profile, deflated: false } } : {}),
    },
    inverted: space === "cmyk" && all(marker.adobe).some(isAdobe),
    encoding: "jpeg",
    data: new Blob([
      new Uint8Array([0xff, marker.start]),
      ...kept.map(({ start, end }) => bytes.subarray(start, end)),
      new Uint8Array([0xff, marker.end]),
    ]),
  }
}
