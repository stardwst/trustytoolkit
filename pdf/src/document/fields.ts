import { PDFArray, PDFDict, PDFName, PDFRef, type PDFDocument } from "@cantoo/pdf-lib"

import type { Edit } from "./edit.ts"

const name = PDFName.of

const refsIn = (value: unknown): PDFRef[] =>
  value instanceof PDFArray ? value.asArray().filter((entry) => entry instanceof PDFRef) : []

export type Fields = {
  /**
   * The form with only the fields that are on the new document's pages. A field that is shown on no
   * page of it goes, along with what was filled in.
   */
  edit: (
    edit: Edit,
    annotations: Iterable<PDFRef>,
  ) => { form?: PDFDict; isGone: (ref: PDFRef) => boolean }
}

/** The outermost fields first, and what each is a part of. */
const parentsOf = (doc: PDFDocument, roots: PDFRef[]): Map<PDFRef, PDFRef | undefined> => {
  const parents = new Map<PDFRef, PDFRef | undefined>()
  const open = roots.map((ref): [PDFRef, PDFRef | undefined] => [ref, undefined])
  while (open.length > 0) {
    const [ref, parent] = open.pop() ?? []
    if (ref === undefined || parents.has(ref)) continue
    parents.set(ref, parent)
    const field = doc.context.lookup(ref)
    if (!(field instanceof PDFDict)) continue
    refsIn(field.lookup(name("Kids"))).forEach((kid) => open.push([kid, ref]))
  }
  return parents
}

export const fieldsOf = (doc: PDFDocument): Fields => {
  const form = doc.catalog.lookupMaybe(name("AcroForm"), PDFDict)
  const roots = refsIn(form?.lookup(name("Fields")))
  const parents = parentsOf(doc, roots)

  return {
    edit: (edit, annotations) => {
      const kept = new Set<PDFRef>()
      for (const annotation of annotations) {
        let field: PDFRef | undefined = parents.has(annotation) ? annotation : undefined
        while (field !== undefined && !kept.has(field)) {
          kept.add(field)
          field = parents.get(field)
        }
      }
      kept.forEach((ref) => {
        const field = doc.context.lookup(ref, PDFDict)
        const kids = refsIn(field.lookup(name("Kids")))
        if (kids.every((kid) => kept.has(kid))) return
        const copy = edit.copy(field)
        copy.set(name("Kids"), doc.context.obj(kids.filter((kid) => kept.has(kid))))
        edit.change(ref, copy)
      })
      const isGone = (ref: PDFRef) => parents.has(ref) && !kept.has(ref)
      if (form === undefined || kept.size === 0) return { isGone }

      const copy = edit.copy(form)
      copy.set(name("Fields"), doc.context.obj(roots.filter((ref) => kept.has(ref))))
      const order = refsIn(form.lookup(name("CO")))
      if (order.length > 0) {
        copy.set(name("CO"), doc.context.obj(order.filter((ref) => kept.has(ref))))
      }
      // The same form once more as XML, with what was filled in on the other pages.
      copy.delete(name("XFA"))
      return { form: copy, isGone }
    },
  }
}
