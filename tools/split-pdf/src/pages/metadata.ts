import { PDFDict, PDFName, PDFRawStream } from "@cantoo/pdf-lib"

import { decode } from "./streams.ts"

const name = PDFName.of

/** Small pictures of pages, which design programs put into the XML that describes a file. */
const thumbnails = /<((?:xmp|xap):Thumbnails)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1\s*>)/g

const strip = (stream: PDFRawStream): PDFRawStream => {
  if (stream.dict.lookup(name("Subtype")) !== name("XML")) return stream
  let text: string
  try {
    // One letter for each byte, so that the rest is written back as it was.
    text = Array.from(decode(stream), (byte) => String.fromCharCode(byte)).join("")
  } catch {
    return stream
  }
  const rest = text.replace(thumbnails, "")
  if (rest === text) return stream
  const dict = PDFDict.fromMapWithContext(new Map(stream.dict.entries()), stream.dict.context)
  dict.delete(name("Filter"))
  dict.delete(name("DecodeParms"))
  return PDFRawStream.of(
    dict,
    Uint8Array.from(rest, (letter) => letter.charCodeAt(0)),
  )
}

const stripped = new WeakMap<PDFRawStream, PDFRawStream>()

/**
 * A description without pictures of pages in it, as they may show pages that are gone. Returns the
 * same stream if it has none. A document split into many files asks about the same one for each, and
 * it may be long, so each is read once.
 */
export const withoutThumbnails = (stream: PDFRawStream): PDFRawStream => {
  const result = stripped.get(stream) ?? strip(stream)
  stripped.set(stream, result)
  return result
}
