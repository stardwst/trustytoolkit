import {
  PDFArray,
  PDFCatalog,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNull,
  PDFObjectParser,
  PDFPageLeaf,
  PDFPageTree,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFRef,
} from "@cantoo/pdf-lib"

import { lettersOf } from "./names.ts"
import { isOddNumber, wordIn, type Bytes } from "./parser.ts"

const code = (letter: string): number => letter.charCodeAt(0)

/** Ends of something that never began. */
const strayEnds = new Set(Array.from(")]{}", code))

/** pdf-lib has a class of its own for each of these. */
const dictOf = (entries: Map<PDFName, PDFObject>, context: PDFContext): PDFDict => {
  const type = entries.get(PDFName.of("Type"))
  if (type === PDFName.of("Catalog")) return PDFCatalog.fromMapWithContext(entries, context)
  if (type === PDFName.of("Pages")) return PDFPageTree.fromMapWithContext(entries, context)
  if (type === PDFName.of("Page")) return PDFPageLeaf.fromMapWithContext(entries, context)
  return PDFDict.fromMapWithContext(entries, context)
}

/**
 * Whether there is something in an object, at any depth, that is kept as the file has it. pdf-lib
 * can't read an object like that, and gives up on a whole group of compressed ones with it.
 */
export const holdsUnread = (object: PDFObject): boolean => {
  if (object instanceof PDFInvalidObject) return true
  if (object instanceof PDFArray) return object.asArray().some(holdsUnread)
  if (object instanceof PDFStream) return holdsUnread(object.dict)
  return object instanceof PDFDict && object.values().some(holdsUnread)
}

/**
 * pdf-lib gives up on an object with a single odd value in it, such as `--5`. Readers go on after
 * it, and so does this. They don't agree on what an odd number is worth, so it stays as it is. All of
 * them take a word for nothing.
 */
class LenientParser extends PDFObjectParser {
  static read(bytes: Uint8Array, context: PDFContext): PDFObject {
    // pdf-lib doesn't export the class of what a parser reads from.
    const { bytes: from } = PDFObjectParser.forBytes(bytes, context) as unknown as { bytes: Bytes }
    return new LenientParser(from, context).parseObject()
  }

  override parseObject(ref?: PDFRef): PDFObject {
    this.skipWhitespaceAndComments()
    const start = this.bytes.offset()
    const word = wordIn(this.bytes)
    if (isOddNumber(lettersOf(word))) return PDFInvalidObject.of(word)
    this.bytes.moveTo(start)
    try {
      return super.parseObject(ref)
    } catch (error) {
      this.bytes.moveTo(start)
      if (wordIn(this.bytes).length === 0) throw error
      return PDFNull
    }
  }

  protected override parseDict(ref?: PDFRef): PDFDict {
    this.bytes.assertNext(code("<"))
    this.bytes.assertNext(code("<"))
    const entries = new Map<PDFName, PDFObject>()
    this.skipWhitespaceAndComments()
    while (this.bytes.peek() !== code(">")) {
      if (this.bytes.peek() === code("/")) {
        const key = this.parseName()
        this.skipWhitespaceAndComments()
        const isAlone = this.bytes.peek() === code(">")
        entries.set(key, isAlone ? PDFNull : this.parseObject(ref))
      } else if (strayEnds.has(this.bytes.peek())) {
        this.bytes.next()
      } else {
        // A value without a name, which readers pass over. This fails at the end of the file.
        this.parseObject(ref)
      }
      this.skipWhitespaceAndComments()
    }
    this.bytes.assertNext(code(">"))
    this.bytes.assertNext(code(">"))
    return dictOf(entries, this.context)
  }
}

/** Reads an object that pdf-lib couldn't, unless it is broken in a way that hides where it ends. */
export const readLeniently = (bytes: Uint8Array, context: PDFContext): PDFObject | undefined => {
  try {
    return LenientParser.read(bytes, context)
  } catch {
    return undefined
  }
}
