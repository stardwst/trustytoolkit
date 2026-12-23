export type Format = "jpeg" | "png" | "webp"

/** What the first look at a file's bytes tells, before anything is decoded. */
export type Kind = {
  format: Format
  /** A WebP that was saved without loss, as graphics often are. A PNG always is. */
  lossless: boolean
  /** A PNG whose pixels point into a list of at most 256 colors. */
  palette: boolean
}

export const types: Record<Format, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
}

export type Chunk = { name: string; start: number; end: number; data: Uint8Array }

const text = (bytes: Uint8Array): string => String.fromCharCode(...bytes)

export const startsWith = (bytes: Uint8Array, prefix: string): boolean =>
  text(bytes.subarray(0, prefix.length)) === prefix

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

/** The parts of a PNG, each with its length, name and checksum. */
export const pngChunks = function* (bytes: Uint8Array): Generator<Chunk> {
  const view = viewOf(bytes)
  let start = 8
  while (start + 12 <= bytes.length) {
    const end = start + 12 + view.getUint32(start)
    if (end > bytes.length) throw new RangeError("The PNG is cut short.")
    const name = text(bytes.subarray(start + 4, start + 8))
    yield { name, start, end, data: bytes.subarray(start + 8, end - 4) }
    if (name === "IEND") return
    start = end
  }
  throw new RangeError("The PNG has no end.")
}

/** The parts of a WebP. One with an odd length is followed by an empty byte. */
export const webpChunks = function* (bytes: Uint8Array): Generator<Chunk> {
  const view = viewOf(bytes)
  const size = Math.min(bytes.length, view.getUint32(4, true) + 8)
  let start = 12
  while (start + 8 <= size) {
    const length = view.getUint32(start + 4, true)
    const end = start + 8 + length
    if (end > bytes.length) throw new RangeError("The WebP is cut short.")
    yield {
      name: text(bytes.subarray(start, start + 4)),
      start,
      end,
      data: bytes.subarray(start + 8, end),
    }
    start = end + (length % 2)
  }
}

export type Inspection = Kind | { problem: "format" | "animated" | "damaged" }

const inspectPng = (bytes: Uint8Array): Inspection => {
  const names = new Set<string>()
  for (const { name } of pngChunks(bytes)) names.add(name)
  if (names.has("acTL")) return { problem: "animated" }
  // The color type is the tenth byte of the header.
  return { format: "png", lossless: true, palette: bytes[25] === 3 }
}

const inspectWebp = (bytes: Uint8Array): Inspection => {
  const names = new Set<string>()
  for (const { name } of webpChunks(bytes)) names.add(name)
  if (names.has("ANIM") || names.has("ANMF")) return { problem: "animated" }
  return { format: "webp", lossless: names.has("VP8L"), palette: false }
}

/** Tells a file's format by its content, as its name may be wrong. */
export const inspect = (bytes: Uint8Array): Inspection => {
  try {
    if (startsWith(bytes, "\u00ff\u00d8\u00ff")) {
      return { format: "jpeg", lossless: false, palette: false }
    }
    if (startsWith(bytes, "\u0089PNG\r\n\u001a\n")) return inspectPng(bytes)
    if (startsWith(bytes, "RIFF") && startsWith(bytes.subarray(8), "WEBP")) {
      return inspectWebp(bytes)
    }
    return { problem: "format" }
  } catch {
    return { problem: "damaged" }
  }
}
