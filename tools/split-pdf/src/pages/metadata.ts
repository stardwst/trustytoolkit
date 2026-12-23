import { decodePDFRawStream, PDFDict, PDFName, PDFRawStream } from "@cantoo/pdf-lib"

const name = PDFName.of

/** Small pictures of pages, which design programs put into the XML that describes a file. */
const thumbnails = /<((?:xmp|xap):Thumbnails)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1\s*>)/g

/**
 * A description without pictures of pages in it, as they may show pages that are gone. Returns the
 * same stream if it has none.
 */
export const withoutThumbnails = (stream: PDFRawStream): PDFRawStream => {
  if (stream.dict.lookup(name("Subtype")) !== name("XML")) return stream
  let text: string
  try {
    // One letter for each byte, so that the rest is written back as it was.
    text = Array.from(decodePDFRawStream(stream).decode(), (byte) =>
      String.fromCharCode(byte),
    ).join("")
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
