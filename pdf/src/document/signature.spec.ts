import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { pdf, sign } from "./fixtures.ts"
import { isSigned, unsign } from "./signature.ts"

const signed = (): Promise<PDFDocument> => pdf(1, (doc, [page]) => page && sign(doc, page, "Ann"))

/** Signs a page, and has `place` say where the field and what shows it are written. */
const signedInPlace = (
  place: (doc: PDFDocument, field: PDFDict) => { fields: unknown[]; annotations: unknown[] },
): Promise<PDFDocument> =>
  pdf(1, (doc, [page]) => {
    if (page === undefined) return
    sign(doc, page, "Ann")
    const field = page.node.Annots()?.lookup(0) as PDFDict
    const { fields, annotations } = place(doc, field)
    doc.catalog.getAcroForm()?.dict.set(PDFName.of("Fields"), doc.context.obj(fields as never))
    page.node.set(PDFName.of("Annots"), doc.context.obj(annotations as never))
  })

const inPlace: Record<string, Parameters<typeof signedInPlace>[0]> = {
  "in the form and on the page": (_, field) => ({
    fields: [field.clone()],
    annotations: [field.clone()],
  }),
  "in the form, with an object that shows it": (doc, field) => {
    const widget = field.clone()
    for (const key of ["FT", "V", "T"]) widget.delete(PDFName.of(key))
    const ref = doc.context.register(widget)
    const whole = field.clone()
    for (const key of ["Subtype", "AP", "Rect"]) whole.delete(PDFName.of(key))
    whole.set(PDFName.of("Kids"), doc.context.obj([ref]))
    return { fields: [whole], annotations: [ref] }
  },
  "in a field that says what it is": (doc, field) => {
    const whole = doc.context.register(
      doc.context.obj({ FT: "Sig", T: field.get(PDFName.of("T")), V: field.get(PDFName.of("V")) }),
    )
    const widget = field.clone()
    for (const key of ["FT", "V", "T"]) widget.delete(PDFName.of(key))
    widget.set(PDFName.of("Parent"), whole)
    doc.context.lookup(whole, PDFDict).set(PDFName.of("Kids"), doc.context.obj([widget]))
    return { fields: [whole], annotations: [widget.clone()] }
  },
  "in the field that it is a part of": (doc, field) => ({
    fields: [doc.context.register(doc.context.obj({ Kids: [field.clone()] }))],
    annotations: [field.clone()],
  }),
}

describe("taking a signature out", () => {
  it("leaves its picture on the page, and nothing that readers would check", async () => {
    const doc = await signed()
    doc.catalog.set(PDFName.of("Perms"), doc.context.obj({}))
    expect(isSigned(doc)).toBe(true)
    unsign(doc)
    expect(isSigned(doc)).toBe(false)
    expect(doc.catalog.has(PDFName.of("Perms"))).toBe(false)
    const annotation = String(doc.getPage(0).node.Annots()?.lookup(0))
    expect(annotation).toContain("/Subtype /Stamp")
    expect(annotation).toContain("/AP")
    expect(annotation).not.toMatch(/\/V |\/FT/)
  })

  it("leaves a document alone that isn't signed", async () => {
    const doc = await pdf(1, (built, [page]) => page && sign(built, page))
    const before = String(doc.catalog.getAcroForm()?.dict)
    unsign(doc)
    expect(String(doc.catalog.getAcroForm()?.dict)).toBe(before)
  })

  context("when a signature is written in place, and not as an object of its own", () => {
    it.each(Object.keys(inPlace))("finds one that is %s, and takes it out", async (where) => {
      const doc = await signedInPlace(inPlace[where]!)
      expect(isSigned(doc)).toBe(true)
      unsign(doc)
      expect(isSigned(doc)).toBe(false)
      expect(String(doc.catalog.getAcroForm()?.dict.lookup(PDFName.of("Fields")))).not.toContain(
        "/V",
      )
      const annotation = String(doc.getPage(0).node.Annots()?.lookup(0))
      expect(annotation).toContain("/Subtype /Stamp")
      expect(annotation).toContain("/AP")
      expect(annotation).not.toMatch(/\/V |\/FT|\/Parent/)
    })
  })
})
