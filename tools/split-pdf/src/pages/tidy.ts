import {
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  type PDFDocument,
  type PDFObject,
} from "@cantoo/pdf-lib"

const name = PDFName.of

type Kind = typeof PDFArray | typeof PDFDict | typeof PDFNumber

/**
 * Takes out entries that aren't what they should be. Says false for one that is there but that
 * pdf-lib couldn't read: readers may well read it, so taking it out would lose what it holds.
 */
const keep = (dict: PDFObject | undefined, kinds: Record<string, Kind>): boolean => {
  if (!(dict instanceof PDFDict)) return true
  return Object.entries(kinds).every(([key, kind]) => {
    if (!dict.has(name(key))) return true
    const value = dict.lookup(name(key))
    if (value instanceof PDFInvalidObject) return false
    if (!(value instanceof kind)) dict.delete(name(key))
    return true
  })
}

/**
 * Some programs write optional entries wrongly, or point them at objects that aren't there. Readers
 * show such a document as if the entry weren't there, so it is taken out before anything is read.
 * Says false if one of them can't be read at all.
 */
export const tidy = ({ catalog, context }: PDFDocument): boolean => {
  let isReadable = keep(catalog, {
    AcroForm: PDFDict,
    AF: PDFArray,
    Dests: PDFDict,
    Names: PDFDict,
    Outlines: PDFDict,
    PageLabels: PDFDict,
    StructTreeRoot: PDFDict,
  })
  const parts: [string, Record<string, Kind>][] = [
    ["Names", { Dests: PDFDict, EmbeddedFiles: PDFDict }],
    ["AcroForm", { Fields: PDFArray }],
    ["StructTreeRoot", { IDTree: PDFDict, ParentTree: PDFDict }],
  ]
  parts.forEach(([key, kinds]) => {
    isReadable = keep(catalog.lookup(name(key)), kinds) && isReadable
  })

  // The pages and the groups that they are in.
  const seen = new Set<unknown>()
  const open: unknown[] = [catalog.lookup(name("Pages"))]
  while (open.length > 0) {
    const node = open.pop()
    if (!(node instanceof PDFDict) || seen.has(node)) continue
    seen.add(node)
    isReadable =
      keep(node, { Annots: PDFArray, CropBox: PDFArray, Rotate: PDFNumber }) && isReadable
    const kids = node.lookup(name("Kids"))
    if (kids instanceof PDFArray) {
      kids.asArray().forEach((kid) => open.push(context.lookup(kid)))
    }
  }
  return isReadable
}
