import { PDFHeader, PDFInvalidObject, PDFName, PDFRef } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { open } from "./document.ts"
import { bytesOf, contentOf, hex, load, pdf, sample, tableOf, widthsOf } from "./fixtures.ts"
import { createPicker } from "./pick.ts"
import { write } from "./write.ts"

const withIdReference = () => sample("id-as-reference.pdf")

const textOf = async (blob: Blob) => new TextDecoder("latin1").decode(await bytesOf(blob))

/** A new file with some of the pages, which count from 1. */
const taken = async (source: Uint8Array, pages: number[]): Promise<Blob> => {
  const pick = createPicker(await open(source))
  return write(
    pick(
      pages.map((page) => page - 1),
      { attachments: false },
    ).file,
  )
}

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
        expect(text).not.toContain("(old thing)")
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
      const textIn = (file: Uint8Array) => Buffer.from(file).toString("latin1")
      const stream = /11 0 obj\n[^]*?stream\n([^]*?)\nendstream/.exec(textIn(source))?.[1]
      expect(stream).toMatch(/\r$/)
      expect(textIn(written)).toContain(`stream\n${stream}\nendstream`)
    })

    it("leaves that object out, as the stream then says it itself", async () => {
      const doc = await open(await sample("indirect-length.pdf"))
      const { used, wanted } = await tableOf(await write(doc.context))
      const unused = [...used].filter((number) => !wanted.has(number))
      // What the table itself and the groups of objects are.
      const text = await textOf(await write(doc.context))
      const own = unused.filter(
        (number) => !new RegExp(`\\n${number} 0 obj\\n<<[^]*?/Type /(ObjStm|XRef)`).test(text),
      )
      expect(own).toEqual([])
    })
  })

  context("when a few pages are taken out of a long document", () => {
    it.each(["1.4", "1.7"])(
      "numbers what is left from 1 on, so that strict readers take it, in version %s",
      async (version) => {
        const source = await sample("long-old.pdf")
        source.set(new TextEncoder().encode(`%PDF-${version}`))
        const file = await taken(source, [100, 200])
        const { size, lines, used, misplaced, wanted, root } = await tableOf(file)
        // One line for every number below the size, the first of which nothing has.
        expect(lines).toEqual(Array.from({ length: size }, (_, number) => number))
        expect([...used]).toEqual(lines.slice(1))
        expect(misplaced).toEqual([])
        expect([...wanted].filter((number) => !used.has(number))).toEqual([])
        expect(used).toContain(root)
        // Some readers refuse a number above a third of the file's length.
        expect(size).toBeLessThan(file.size / 3)
        const written = await load(file)
        expect(written.getPageCount()).toBe(2)
        expect(contentOf(written)).toContain("(Page 200)")
      },
    )
  })

  context("when an object is written so wrongly that it can't be changed", () => {
    it("leaves the numbers that it leads to as they are", async () => {
      // A graphics state that pdf-lib can't read. It leads to object 50, and to 7, which isn't there.
      const doc = await open(await sample("unreadable-state.pdf"))
      const { used, misplaced } = await tableOf(await write(doc.context))
      expect(used).toContain(50)
      expect(used).not.toContain(7)
      expect(misplaced).toEqual([])
    })
  })

  context("when such an object leads to a number that nothing has", () => {
    it("still leads nowhere once pages are taken out and others are added", async () => {
      const doc = await pdf(2)
      await doc.flush()
      // The next one, which the first object to be added would get. The odd object has the one before.
      const missing = doc.context.largestObjectNumber + 2
      const odd = new TextEncoder().encode(`<< /Fonts [${missing} 0 R] /Odd ( >>`)
      doc.getPage(0).node.set(PDFName.of("Odd"), doc.context.register(PDFInvalidObject.of(odd)))
      const { used } = await tableOf(await taken(await doc.save({ useObjectStreams: false }), [1]))
      expect(used).not.toContain(missing)
    })
  })

  context("when such an object says the wrong generation of what it leads to", () => {
    it("keeps the object that has the number", async () => {
      const doc = await pdf(1)
      await doc.flush()
      const font = PDFRef.of(50, 3)
      doc.context.assign(font, doc.context.obj({ Type: "Font", BaseFont: "Kept" }))
      const odd = PDFInvalidObject.of(new TextEncoder().encode("<< /Fonts [50 0 R] /Odd ( >>"))
      doc.catalog.set(PDFName.of("Odd"), doc.context.register(odd))
      const text = await textOf(await write(doc.context))
      expect(text).toMatch(/\n50 3 obj\n<<[^>]*\/BaseFont \/Kept/)
    })
  })

  context("when pdf-lib couldn't find the end of a stream at first", () => {
    it("numbers it from 1 on like the rest, once its length is known", async () => {
      const file = await taken(await sample("word-stream.pdf"), [200])
      const { size, misplaced } = await tableOf(file)
      expect(misplaced).toEqual([])
      expect(size).toBeLessThan(20)
      expect(contentOf(await load(file))).toContain("(Upstream)")
    })

    it("goes by where the stream ends if its length is wrong", async () => {
      const doc = await open(await sample("word-stream-wrong-length.pdf"))
      const content = contentOf(await load(await write(doc.context)))
      expect(content).toContain("BT /F1 18 Tf 20 100 Td (Upstream) Tj ET")
    })
  })

  context("when a trailer leads to its ID instead of holding it", () => {
    it.each([
      {
        how: "for all pages",
        written: async () => write((await open(await withIdReference())).context),
      },
      {
        how: "for some",
        written: async () => taken(await withIdReference(), [2]),
      },
    ])("holds it itself, $how", async ({ written }) => {
      expect(await textOf(await written())).toMatch(/\/ID \[ <00112233[0-9a-f]+> <0011/)
    })
  })
})
