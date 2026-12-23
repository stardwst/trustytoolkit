import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFStream,
  type PDFDocument,
} from "@cantoo/pdf-lib"

const name = PDFName.of

/** An annotation's flags: it is printed, and people can't change or move it by accident. */
const fixed = 4 | 64 | 128

const refsIn = (array: PDFArray | undefined): PDFRef[] =>
  array?.asArray().filter((value) => value instanceof PDFRef) ?? []

const formOf = ({ catalog }: PDFDocument) => catalog.lookupMaybe(name("AcroForm"), PDFDict)

/** Every field that has been signed, along with where it is shown. An empty one doesn't count. */
const signaturesOf = (doc: PDFDocument): Set<PDFRef> => {
  const signed = new Set<PDFRef>()
  const seen = new Set<PDFRef>()
  const open = refsIn(formOf(doc)?.lookupMaybe(name("Fields"), PDFArray)).map((ref) => ({
    ref,
    type: undefined as unknown,
    value: undefined as unknown,
  }))
  while (open.length > 0) {
    const next = open.pop()
    if (next === undefined || seen.has(next.ref)) continue
    seen.add(next.ref)
    const field = doc.context.lookup(next.ref)
    if (!(field instanceof PDFDict)) continue
    // A field's kids are of its type and have its value.
    const type = field.lookup(name("FT")) ?? next.type
    const value = field.lookup(name("V")) ?? next.value
    if (type === name("Sig") && value !== undefined) signed.add(next.ref)
    const kids = field.lookup(name("Kids"))
    if (kids instanceof PDFArray) refsIn(kids).forEach((ref) => open.push({ ref, type, value }))
  }
  return signed
}

export const isSigned = (doc: PDFDocument): boolean => signaturesOf(doc).size > 0

const isDrawn = (widget: PDFDict): boolean =>
  widget.lookupMaybe(name("AP"), PDFDict)?.lookup(name("N")) instanceof PDFStream

/** Keeps what a signature looks like, but nothing that says it is one. */
const toStamp = (widget: PDFDict): void => {
  const flags = widget.lookupMaybe(name("F"), PDFNumber)?.asNumber() ?? 0
  for (const key of ["FT", "V", "T", "TU", "Ff", "Parent", "Kids", "Lock", "SV", "MK", "A", "AA"]) {
    widget.delete(name(key))
  }
  widget.set(name("Subtype"), name("Stamp"))
  widget.set(name("F"), PDFNumber.of(flags | fixed))
}

/**
 * Takes signatures out of a document that is about to change. They would no longer be valid, and
 * readers would warn about them. What they look like stays, as a picture on the page.
 */
export const unsign = (doc: PDFDocument): void => {
  const signed = signaturesOf(doc)
  if (signed.size === 0) return
  const without = (array: PDFArray, dropped: ReadonlySet<unknown>): PDFArray =>
    doc.context.obj(array.asArray().filter((value) => !dropped.has(value)))

  const blank = new Set<PDFRef>()
  signed.forEach((ref) => {
    const field = doc.context.lookup(ref, PDFDict)
    const parent = field.lookupMaybe(name("Parent"), PDFDict)
    const siblings = parent?.lookupMaybe(name("Kids"), PDFArray)
    if (siblings !== undefined) parent?.set(name("Kids"), without(siblings, signed))
    if (isDrawn(field)) toStamp(field)
    else blank.add(ref)
  })
  doc.getPages().forEach(({ node }) => {
    const annotations = node.Annots()
    if (annotations?.asArray().some((value) => value instanceof PDFRef && blank.has(value))) {
      node.set(name("Annots"), without(annotations, blank))
    }
  })

  const form = formOf(doc)
  const fields = form?.lookupMaybe(name("Fields"), PDFArray)
  if (fields !== undefined) form?.set(name("Fields"), without(fields, signed))
  form?.delete(name("SigFlags"))
  // What a signature allowed people to change, and what proves that it was valid.
  doc.catalog.delete(name("Perms"))
  doc.catalog.delete(name("DSS"))
}
