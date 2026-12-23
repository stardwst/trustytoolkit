import {
  PDFCatalog,
  PDFDict,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFObjectParser,
  PDFPageLeaf,
  PDFPageTree,
  type PDFContext,
  type PDFObject,
  type PDFRef,
} from "@cantoo/pdf-lib"

type Bytes = ConstructorParameters<typeof PDFObjectParser>[0]

const code = (letter: string): number => letter.charCodeAt(0)

/** What a word can't have in it: spaces, and what other kinds of values begin or end with. */
const breaks = new Set(Array.from("\0\t\n\f\r ()<>[]{}/%", code))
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
 * What readers make of a word that isn't a value. In a number they pass over a sign that is in the
 * wrong place, as Adobe Reader does. Any other word says nothing.
 */
const valueOf = (word: string): PDFObject => {
  if (!/^[-+.\d]+$/.test(word)) return PDFNull
  const size = Number.parseFloat(word.replace(/[-+]/g, "")) || 0
  return PDFNumber.of(word.startsWith("-") ? -size : size)
}

/**
 * pdf-lib gives up on an object with a single odd value in it, such as `--5`. Readers go on after
 * it, and so does this. The object is written without the flaw, so that others can read it too.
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
    try {
      return super.parseObject(ref)
    } catch (error) {
      this.bytes.moveTo(start)
      while (!this.bytes.done() && !breaks.has(this.bytes.peek())) this.bytes.next()
      if (this.bytes.offset() === start) throw error
      const word = this.bytes.slice(start, this.bytes.offset())
      return valueOf(new TextDecoder("latin1").decode(word))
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
