import { PDFDocument, PDFName } from "@cantoo/pdf-lib"
import { describe, expect, it } from "@trustytoolkit/utils/test"

import { pdf, sign } from "./fixtures.ts"
import { isSigned, unsign } from "./signature.ts"

const signed = (): Promise<PDFDocument> => pdf(1, (doc, [page]) => page && sign(doc, page, "Ann"))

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
})
