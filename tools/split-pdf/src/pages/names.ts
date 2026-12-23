import { PDFName } from "@cantoo/pdf-lib"

const upper = (text: string): string => text.toUpperCase()

/** One letter for each byte. `TextDecoder` can't do this: its "latin1" is another set of letters. */
export const lettersOf = (bytes: Uint8Array): string => {
  // A function takes only so many arguments at once.
  const size = 8192
  const parts: string[] = []
  for (let start = 0; start < bytes.length; start += size) {
    parts.push(String.fromCharCode(...bytes.subarray(start, start + size)))
  }
  return parts.join("")
}

/**
 * The name that a file writes like this, without the slash. A letter may be written as a code, such
 * as `#20` for a space. pdf-lib only knows such codes with capital letters.
 */
export const nameOf = (written: string): PDFName =>
  PDFName.of(written.includes("#") ? written.replace(/#[\da-f]{2}/gi, upper) : written)
