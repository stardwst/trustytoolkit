import { PDFHeader } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { open } from "./document.ts"
import { bytesOf, contentOf, hex, load, pdf, sample, widthsOf } from "./fixtures.ts"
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

  context("when an object number was freed and used again", () => {
    it.each(["reused-number.pdf", "reused-number-1.4.pdf"])(
      "writes what has it now, from %s",
      async (file) => {
        const doc = await open(await sample(file))
        const text = await textOf(await write(doc.context))
        expect(text).not.toMatch(/(?<!\d)5 0 obj/)
        const written = await load(await write(doc.context))
        expect(contentOf(written)).toContain("/BaseFont /Courier")
        expect(contentOf(written)).not.toContain("(old thing)")
      },
    )
  })

  context("when a stream's length is an object of its own", () => {
    it("writes every byte of it, also a last one that looks like the end of a line", async () => {
      const source = await sample("indirect-length.pdf")
      const doc = await open(source)
      const written = await bytesOf(await write(doc.context))
      // Both as a program that doesn't use pdf-lib would see them: between these words.
      const streamOf = (file: Uint8Array) =>
        /11 0 obj\n[^]*?stream\n([^]*?)\nendstream/.exec(Buffer.from(file).toString("latin1"))?.[1]
      expect(streamOf(source)).toMatch(/\r$/)
      expect(streamOf(written)).toBe(streamOf(source))
    })
  })
})
