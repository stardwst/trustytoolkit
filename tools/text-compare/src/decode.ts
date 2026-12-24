export type Encoding = "utf-8" | "utf-16le" | "utf-16be"

export type Decoded = { text: string; encoding: Encoding } | { problem: "wide" | "other" }

const sample = 1000

/** Plain letters in UTF-16 have a zero in every second byte, and other text has hardly any zeros. */
const isWide = (bytes: Uint8Array): boolean => {
  const start = bytes.subarray(0, sample)
  const zeros = [0, 1].map(
    (offset) => start.filter((byte, at) => at % 2 === offset && byte === 0).length,
  )
  return start.length > 3 && Math.max(...zeros) > start.length / 4 && Math.min(...zeros) === 0
}

const encodingOf = ([first, second]: Uint8Array): Encoding => {
  if (first === 0xff && second === 0xfe) return "utf-16le"
  if (first === 0xfe && second === 0xff) return "utf-16be"
  return "utf-8"
}

/**
 * A file's text, with the mark at its start if there is one. Otherwise what is in the way: it says
 * `wide` for UTF-16 without a mark. Nothing is guessed or replaced, as people look for differences.
 */
export const decode = (bytes: Uint8Array): Decoded => {
  const encoding = encodingOf(bytes)
  if (encoding === "utf-8" && isWide(bytes)) return { problem: "wide" }
  try {
    const text = new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes)
    return { text, encoding }
  } catch (error) {
    if (error instanceof TypeError) return { problem: "other" }
    throw error
  }
}
