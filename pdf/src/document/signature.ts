import { PDFArray, PDFDict, PDFName, PDFNumber, PDFStream, type PDFDocument } from "@cantoo/pdf-lib"

import { dictionariesIn, formOf, inherited } from "./form.ts"

const name = PDFName.of

/** An annotation's flags: it is printed, and people can't change or move it by accident. */
const fixed = 4 | 64 | 128

/** Every field that has been signed, along with where it is shown. An empty one doesn't count. */
const signaturesOf = (doc: PDFDocument): Set<PDFDict> => {
  const signed = new Set<PDFDict>()
  const seen = new Set<PDFDict>()
  const open = dictionariesIn(formOf(doc)?.lookupMaybe(name("Fields"), PDFArray)).map((field) => ({
    field,
    type: undefined as unknown,
    value: undefined as unknown,
  }))
  while (open.length > 0) {
    const next = open.pop()
    if (next === undefined || seen.has(next.field)) continue
    const { field } = next
    seen.add(field)
    // A field's kids are of its type and have its value.
    const type = field.lookup(name("FT")) ?? next.type
    const value = field.lookup(name("V")) ?? next.value
    if (type === name("Sig") && value !== undefined) signed.add(field)
    const kids = field.lookup(name("Kids"))
    if (!(kids instanceof PDFArray)) continue
    dictionariesIn(kids).forEach((kid) => open.push({ field: kid, type, value }))
  }
  return signed
}

/** A field that is written in place is there twice: in the form, and once more on its page. */
const showsSignature = (annotation: PDFDict): boolean =>
  inherited(annotation, "FT") === name("Sig") && inherited(annotation, "V") !== undefined

export const isSigned = (doc: PDFDocument): boolean => signaturesOf(doc).size > 0

// Nothing here expects an entry to be of the right type, as a damaged field must not stop a tool.

const isDrawn = (widget: PDFDict): boolean => {
  const look = widget.lookup(name("AP"))
  return look instanceof PDFDict && look.lookup(name("N")) instanceof PDFStream
}

/** Keeps what a signature looks like, but nothing that says it is one. */
const toStamp = (widget: PDFDict): void => {
  const flags = widget.lookup(name("F"))
  for (const key of ["FT", "V", "T", "TU", "Ff", "Parent", "Kids", "Lock", "SV", "MK", "A", "AA"]) {
    widget.delete(name(key))
  }
  widget.set(name("Subtype"), name("Stamp"))
  widget.set(name("F"), PDFNumber.of((flags instanceof PDFNumber ? flags.asNumber() : 0) | fixed))
}

/**
 * Takes signatures out of a document that is about to change. They would no longer be valid, and
 * readers would warn about them. What they look like stays, as a picture on the page.
 */
export const unsign = (doc: PDFDocument): void => {
  const signed = signaturesOf(doc)
  if (signed.size === 0) return
  const without = (array: PDFArray, dropped: ReadonlySet<unknown>): PDFArray =>
    doc.context.obj(array.asArray().filter((_, index) => !dropped.has(array.lookup(index))))
  const pages = doc.getPages().map(({ node }) => ({ node, annotations: node.Annots() }))
  // Found first, as they are only known by their fields, which are about to change.
  const shown = pages
    .flatMap(({ annotations }) => dictionariesIn(annotations))
    .filter(showsSignature)

  const blank = new Set<PDFDict>()
  new Set([...signed, ...shown]).forEach((field) => {
    const parent = field.lookup(name("Parent"))
    const siblings = parent instanceof PDFDict ? parent.lookup(name("Kids")) : undefined
    if (parent instanceof PDFDict && siblings instanceof PDFArray) {
      parent.set(name("Kids"), without(siblings, signed))
    }
    if (isDrawn(field)) toStamp(field)
    else blank.add(field)
  })
  pages.forEach(({ node, annotations }) => {
    if (annotations === undefined) return
    if (!dictionariesIn(annotations).some((annotation) => blank.has(annotation))) return
    node.set(name("Annots"), without(annotations, blank))
  })

  const form = formOf(doc)
  const fields = form?.lookupMaybe(name("Fields"), PDFArray)
  if (fields !== undefined) form?.set(name("Fields"), without(fields, signed))
  form?.delete(name("SigFlags"))
  // What a signature allowed people to change, and what proves that it was valid.
  doc.catalog.delete(name("Perms"))
  doc.catalog.delete(name("DSS"))
}
