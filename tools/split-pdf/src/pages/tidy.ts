import {
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  type PDFContext,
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
 * Whether everything in a list or a tree can be read. The tools go through these one by one, and
 * would leave out what they can't read. `keys` are what leads from one of them to the next.
 */
const isReadable = (
  context: PDFContext,
  start: PDFObject | undefined,
  keys: readonly string[] = [],
): boolean => {
  const seen = new Set<PDFObject>()
  const open = [start]
  while (open.length > 0) {
    const object = context.lookup(open.pop())
    if (object === undefined || seen.has(object)) continue
    seen.add(object)
    if (object instanceof PDFInvalidObject) return false
    if (object instanceof PDFArray) object.asArray().forEach((entry) => open.push(entry))
    if (object instanceof PDFDict) keys.forEach((key) => open.push(object.get(name(key))))
  }
  return true
}

/**
 * Some programs write optional entries wrongly, or point them at objects that aren't there. Readers
 * show such a document as if the entry weren't there, so it is taken out before anything is read.
 * Says false if one of them, or a part of it, can't be read at all.
 */
export const tidy = ({ catalog, context }: PDFDocument): boolean => {
  let isSound = keep(catalog, {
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
    isSound = keep(catalog.lookup(name(key)), kinds) && isSound
  })

  const names = catalog.lookup(name("Names"))
  const structure = catalog.lookup(name("StructTreeRoot"))
  const trees: [unknown, string, string[]][] = [
    [catalog.lookup(name("AcroForm")), "Fields", ["Kids"]],
    [catalog, "Outlines", ["First", "Next"]],
    [catalog, "PageLabels", ["Kids"]],
    [catalog, "StructTreeRoot", ["K"]],
    [structure, "IDTree", ["Kids"]],
    [structure, "ParentTree", ["Kids"]],
    [names, "Dests", ["Kids"]],
    [names, "EmbeddedFiles", ["Kids"]],
  ]
  trees.forEach(([holder, key, keys]) => {
    const start = holder instanceof PDFDict ? holder.get(name(key)) : undefined
    isSound = isReadable(context, start, keys) && isSound
  })

  // The pages and the groups that they are in.
  const seen = new Set<unknown>()
  const open: unknown[] = [catalog.lookup(name("Pages"))]
  while (open.length > 0) {
    const node = open.pop()
    if (!(node instanceof PDFDict) || seen.has(node)) continue
    seen.add(node)
    isSound =
      keep(node, { Annots: PDFArray, CropBox: PDFArray, Rotate: PDFNumber }) &&
      isReadable(context, node.get(name("Annots"))) &&
      isSound
    const kids = node.lookup(name("Kids"))
    if (kids instanceof PDFArray) {
      kids.asArray().forEach((kid) => open.push(context.lookup(kid)))
    }
  }
  return isSound
}
