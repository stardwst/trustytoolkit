import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  type PDFDocument,
  type PDFObject,
} from "@cantoo/pdf-lib"

const name = PDFName.of

type Kind = typeof PDFArray | typeof PDFDict | typeof PDFNumber

/** Takes out entries that aren't what they should be. */
const keep = (dict: PDFObject | undefined, kinds: Record<string, Kind>): void => {
  if (!(dict instanceof PDFDict)) return
  Object.entries(kinds).forEach(([key, kind]) => {
    if (dict.has(name(key)) && !(dict.lookup(name(key)) instanceof kind)) dict.delete(name(key))
  })
}

/**
 * Some programs write optional entries wrongly, or point them at objects that aren't there. Readers
 * show such a document as if the entry weren't there, so it is taken out before anything is read.
 */
export const tidy = ({ catalog, context }: PDFDocument): void => {
  keep(catalog, {
    AcroForm: PDFDict,
    AF: PDFArray,
    Dests: PDFDict,
    Names: PDFDict,
    Outlines: PDFDict,
    PageLabels: PDFDict,
    StructTreeRoot: PDFDict,
  })
  keep(catalog.lookup(name("Names")), { Dests: PDFDict, EmbeddedFiles: PDFDict })
  keep(catalog.lookup(name("AcroForm")), { Fields: PDFArray })
  keep(catalog.lookup(name("StructTreeRoot")), { IDTree: PDFDict, ParentTree: PDFDict })

  // The pages and the groups that they are in.
  const seen = new Set<unknown>()
  const open: unknown[] = [catalog.lookup(name("Pages"))]
  while (open.length > 0) {
    const node = open.pop()
    if (!(node instanceof PDFDict) || seen.has(node)) continue
    seen.add(node)
    keep(node, { Annots: PDFArray, CropBox: PDFArray, Rotate: PDFNumber })
    const kids = node.lookup(name("Kids"))
    if (kids instanceof PDFArray) {
      kids.asArray().forEach((kid) => open.push(context.lookup(kid)))
    }
  }
}
