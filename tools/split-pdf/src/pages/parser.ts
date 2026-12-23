import {
  PDFInvalidObject,
  PDFNumber,
  PDFObjectParser,
  type PDFName,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { lettersOf, nameOf } from "./names.ts"

/** What a parser reads from. pdf-lib doesn't export the class. */
export type Bytes = ConstructorParameters<typeof PDFObjectParser>[0]

const code = (letter: string): number => letter.charCodeAt(0)

/** What a word can't have in it: spaces, and what other kinds of values begin or end with. */
const breaks = new Set(Array.from("\0\t\n\f\r ()<>[]{}/%", code))

/** Reads what comes next, up to where another value may begin. */
export const wordIn = (bytes: Bytes): Uint8Array => {
  const start = bytes.offset()
  while (!bytes.done() && !breaks.has(bytes.peek())) bytes.next()
  return bytes.slice(start, bytes.offset())
}

/** Whether a word begins like a number but isn't one, such as `--5`, `3-00` or `1e3`. */
export const isOddNumber = (word: string): boolean =>
  /^[-+.\d]/.test(word) && !/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(word)

const isDigit = (byte: number): boolean => byte >= code("0") && byte <= code("9")

/**
 * Passes over what comes next, up to where it can't be a part of a number, and says whether that is
 * an odd number. A long file has millions of numbers, so this only looks at bytes.
 */
const passNumber = (bytes: Bytes): boolean => {
  let digits = 0
  let dots = 0
  let isOdd = false
  for (let index = 0; !bytes.done(); index += 1) {
    const byte = bytes.peek()
    if (isDigit(byte)) digits += 1
    else if (byte === code(".")) dots += 1
    else if (byte === code("+") || byte === code("-")) isOdd ||= index > 0
    else break
    bytes.next()
  }
  return isOdd || digits === 0 || dots > 1
}

type Parser = { bytes: Bytes }
type Parse = (this: Parser) => PDFObject

const own = PDFObjectParser.prototype as unknown as { parseNumberOrRef: Parse }
const { parseNumberOrRef } = own

const mended: { parseName: (this: Parser) => PDFName; parseNumberOrRef: Parse } = {
  /** pdf-lib decodes the codes in a name twice, so that `/C#2320`, which is `C#20`, became `C `. */
  parseName() {
    // This has to fail for a word that isn't a name, so that the object is read leniently instead.
    this.bytes.assertNext(code("/"))
    let written = ""
    while (!this.bytes.done() && !breaks.has(this.bytes.peek())) {
      written += String.fromCharCode(this.bytes.next())
    }
    return nameOf(written)
  },

  /**
   * pdf-lib makes two numbers of `1.5.0`, and gives up on an object that has `--5` in it. Readers
   * don't agree on what such a number is worth, so it stays as the file has it.
   */
  parseNumberOrRef() {
    const start = this.bytes.offset()
    const isOdd = passNumber(this.bytes)
    const stop = this.bytes.offset()
    const word = () => this.bytes.slice(start, stop)
    if (isOdd) return PDFInvalidObject.of(word())
    this.bytes.moveTo(start)
    try {
      return parseNumberOrRef.call(this)
    } catch {
      this.bytes.moveTo(stop)
      const value = Number(lettersOf(word()))
      // It gives up on hundreds of digits. It also does if a number like those above comes next, as
      // it looks for a reference, such as `1 0 R`.
      return Number.isFinite(value) ? PDFNumber.of(value) : PDFInvalidObject.of(word())
    }
  },
}

/** Mends what pdf-lib gets wrong in values, for every file that it reads from then on. */
export const mendParser = (): void => {
  Object.assign(PDFObjectParser.prototype, mended)
}
