import { PDFHeader } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { bytesOf, contentOf, hex, load, pdf, widthsOf } from "./fixtures.ts"
import { write } from "./write.ts"

const textOf = async (blob: Blob) => new TextDecoder("latin1").decode(await bytesOf(blob))

describe("writing a document", () => {
  it("makes a file with the same contents", async () => {
    const doc = await pdf(300)
    await doc.flush()
    const written = await load(await write(doc.context))
    expect(widthsOf(written)).toEqual(widthsOf(doc))
    expect(contentOf(written)).toContain(hex("Page 300"))
  })

  it("says where its objects are", async () => {
    const doc = await pdf(2)
    await doc.flush()
    const text = await textOf(await write(doc.context))
    const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)?.[1])
    expect(text.slice(start)).toMatch(/^\d+ 0 obj\n<<\n[^]*\/Type \/XRef/)
  })

  context("when a document is in an old version, as archives want it", () => {
    it("uses nothing that came later", async () => {
      const doc = await pdf(2)
      await doc.flush()
      doc.context.header = PDFHeader.forVersion(1, 4)
      const text = await textOf(await write(doc.context))
      expect(text).toMatch(/^%PDF-1\.4/)
      expect(text).not.toMatch(/ObjStm|\/XRef/)
    })
  })
})
