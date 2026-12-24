/** Text can't have a zero byte, but half the bytes of plain letters in UTF-16 and UTF-32 are zero. */
const isWide = ([first, second, third, fourth]: Uint8Array): boolean =>
  (first !== undefined && second !== undefined && first * second === 0) ||
  (third === 0 && fourth === 0)

/**
 * A file's text, with the mark at its start if there is one. Otherwise what is in the way: it says
 * `wide` for UTF-16 without a mark and UTF-32. Nothing is replaced where bytes don't belong.
 */
export const decode = (bytes: Uint8Array): { text: string } | { problem: "wide" | "other" } => {
  if (isWide(bytes)) return { problem: "wide" }
  const [first, second] = bytes
  const encoding =
    first === 0xff && second === 0xfe
      ? "utf-16le"
      : first === 0xfe && second === 0xff
        ? "utf-16be"
        : "utf-8"
  try {
    return { text: new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes) }
  } catch (error) {
    if (error instanceof TypeError) return { problem: "other" }
    throw error
  }
}
