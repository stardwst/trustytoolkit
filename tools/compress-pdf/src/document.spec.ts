import { PDFDocument, PDFRef, PDFString, type PDFPage } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { check, dropReaderRights, open } from "./document.ts"
import { bytesOf, type Content, image, name, pdf, photo, place, textOf } from "./fixtures.ts"
import { outline } from "./pages.ts"

const signature = { Type: "Sig", ByteRange: [0, 1, 2, 3], Contents: PDFString.of("signature") }

/** Saved so that every object can be read, and broken, as text. */
const asText = async (doc: PDFDocument): Promise<string> =>
  textOf(await doc.save({ useObjectStreams: false }))

/** A first page that stays sound, and a second one whose text has a font and contents of its own. */
const twoPages = async (build: (page: PDFPage) => void = () => {}): Promise<string> => {
  const doc = await PDFDocument.create()
  doc.addPage()
  const page = doc.addPage()
  page.drawText("Invoice total 41")
  build(page)
  return asText(doc)
}

/** Puts a key that isn't a name in the first object that has `mark`, so that it can't be parsed. */
const spoil = (text: string, mark: string): Uint8Array => {
  const at = text.indexOf(mark)
  expect(at).toBeGreaterThan(0)
  return bytesOf(`${text.slice(0, at)}7 7 ${text.slice(at)}`)
}

/** A font that has its letters in a file of its own, as most do, two steps away from the page. */
const withFontFile = (file: (doc: PDFDocument) => PDFRef) =>
  pdf((doc, page) => {
    const { context: objects } = doc
    const descriptor = objects.obj({ Type: "FontDescriptor", FontFile2: file(doc) })
    const inner = objects.obj({
      Type: "Font",
      Subtype: "CIDFontType2",
      FontDescriptor: objects.register(descriptor),
    })
    const font = objects.obj({
      Type: "Font",
      Subtype: "Type0",
      DescendantFonts: [objects.register(inner)],
    })
    page.node.setFontDictionary(name("F9"), objects.register(font))
  })

/** A page with an annotation that leads to an object which the file never had. */
const withDangling = (content: (doc: PDFDocument, ref: PDFRef) => Content) =>
  pdf((doc, page) => {
    const missing = PDFRef.of(9999)
    page.node.set(name("Annots"), doc.context.obj([missing]))
    doc.catalog.set(name("Extra"), doc.context.obj(content(doc, missing)))
  })

describe("check", () => {
  context("when a file is a sound PDF", () => {
    it("lets it through", async () => {
      expect(check(await pdf())).toEqual({ losses: [] })
    })
  })

  context("when a file isn't a PDF, whatever it is called", () => {
    it("says so", () => {
      expect(check(new TextEncoder().encode("<html></html>"))).toEqual({ problem: "format" })
      expect(check(new Uint8Array())).toEqual({ problem: "format" })
    })
  })

  context("when a file is cut off", () => {
    it("says that it is damaged", async () => {
      const doc = await PDFDocument.create()
      doc.addPage().drawText("Hello")
      const bytes = await doc.save({ useObjectStreams: false })
      for (const share of [0.1, 0.25, 0.5]) {
        expect(check(bytes.slice(0, bytes.length * share))).toEqual({ problem: "damaged" })
      }
    })
  })

  context("when one of its pages can't be read", () => {
    it("says that it is damaged, rather than leave the page out", async () => {
      const doc = await PDFDocument.create()
      doc.addPage([300, 200])
      doc.addPage([400, 200])
      const text = new TextDecoder("latin1").decode(await doc.save({ useObjectStreams: false }))
      const broken = text.replace("/MediaBox [ 0 0 400", "123456789 [ 0 0 400")
      expect(broken).not.toBe(text)
      const bytes = Uint8Array.from(broken, (letter) => letter.charCodeAt(0))
      expect(check(bytes)).toEqual({ problem: "damaged" })
    })
  })

  context("when its pages survive but what they draw doesn't", () => {
    const damaged = { problem: "damaged" }

    it("refuses a font that can't be parsed", async () => {
      const text = await twoPages()
      expect(check(bytesOf(text))).toEqual({ losses: [] })
      expect(check(spoil(text, "/BaseFont"))).toEqual(damaged)
    })

    it("refuses contents that can't be parsed", async () => {
      const text = await twoPages()
      expect(check(spoil(text, "/Filter /FlateDecode"))).toEqual(damaged)
    })

    it("refuses an image that can't be parsed", async () => {
      const text = await twoPages((page) => {
        place(page, image(page.doc, photo(20, 20, 3), [20, 20], {}), 20, 20)
      })
      expect(check(spoil(text, "/Subtype /Image"))).toEqual(damaged)
    })

    it("refuses a file that was cut off before the contents of its last page", async () => {
      const doc = await PDFDocument.create()
      const pages = [doc.addPage(), doc.addPage()]
      // Added after both pages, so that the file has both before either one's contents.
      pages.forEach((page, index) => page.drawText(`Page ${index}`))
      const text = await asText(doc)
      const last = [...text.matchAll(/\n\d+ 0 obj\n<<\n\/Filter/g)].at(-1)?.index ?? 0
      expect(last).toBeGreaterThan(text.lastIndexOf("/Type /Page\n"))
      expect(check(bytesOf(text.slice(0, last)))).toEqual(damaged)
    })

    it("refuses a file that was cut off in the middle of its last stream", async () => {
      const doc = await PDFDocument.create()
      const page = doc.addPage([400, 400])
      place(page, image(doc, photo(100, 100, 3), [100, 100], {}), 100, 100)
      const ref = image(doc, photo(100, 100, 3), [100, 100], {})
      place(page, ref, 100, 100)
      const text = await asText(doc)
      const last = text.lastIndexOf("\nendstream")
      expect(check(bytesOf(text.slice(0, last - 20)))).toEqual(damaged)
    })

    it("refuses a font whose file is missing", async () => {
      const sound = await withFontFile((doc) => doc.context.register(doc.context.stream("font")))
      expect(check(sound)).toEqual({ losses: [] })
      expect(check(await withFontFile(() => PDFRef.of(9999)))).toEqual(damaged)
    })

    it("refuses an annotation that can't be parsed", async () => {
      const text = await twoPages((page) => {
        const note = page.doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: [0, 0, 9, 9] })
        page.node.addAnnot(page.doc.context.register(note))
      })
      expect(check(spoil(text, "/Subtype /Text"))).toEqual(damaged)
    })
  })

  context("when a file leads to an object that it never had", () => {
    it("lets it through where no page needs it, as nothing is lost", async () => {
      expect(check(await withDangling(() => ({})))).toEqual({ losses: [] })
    })
  })

  context("when only the index at the end of a file is broken", () => {
    it("lets it through, as nothing is missing", async () => {
      const doc = await PDFDocument.create()
      doc.addPage()
      doc.addPage().drawText("Hello")
      const text = new TextDecoder("latin1").decode(await doc.save({ useObjectStreams: false }))
      const broken = text.replace(/startxref\s+\d+/, "startxref\n1")
      const bytes = Uint8Array.from(broken, (letter) => letter.charCodeAt(0))
      expect(check(bytes)).toEqual({ losses: [] })
    })
  })

  context("when a file is protected, with or without a password to open it", () => {
    it("says so", async () => {
      for (const userPassword of ["secret", ""]) {
        // oxlint-disable-next-line no-await-in-loop
        const doc = await PDFDocument.create()
        doc.addPage()
        // oxlint-disable-next-line no-await-in-loop
        await doc.encrypt({ userPassword, ownerPassword: "owner" })
        // oxlint-disable-next-line no-await-in-loop
        expect(check(await doc.save())).toEqual({ problem: "password" })
      }
    })
  })

  context("when a file is signed", () => {
    it("says what it would lose", async () => {
      const bytes = await pdf((doc) => {
        const value = doc.context.register(doc.context.obj(signature))
        const field = doc.context.register(doc.context.obj({ FT: "Sig", V: value }))
        doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: [field], SigFlags: 3 }))
      })
      expect(check(bytes)).toEqual({ losses: ["signature"] })
    })

    it.each(["in the form", "on a page", "in a part of a field"])(
      "finds a signature that is written in place, %s",
      async (where) => {
        const bytes = await pdf((doc, page) => {
          const field = { FT: "Sig", V: signature }
          if (where === "on a page") page.node.set(name("Annots"), doc.context.obj([field]))
          const fields = where === "in the form" ? [field] : [{ Kids: [field] }]
          if (where !== "on a page") {
            doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: fields }))
          }
        })
        expect(check(bytes)).toEqual({ losses: ["signature"] })
      },
    )
  })

  context("when a file has pictures in the four inks of a printer", () => {
    it("says that their colors would change", async () => {
      const bytes = await pdf((doc, page) => {
        const content = { ColorSpace: "DeviceCMYK" }
        place(page, image(doc, photo(100, 100, 4), [100, 100], content), 100, 100)
      })
      expect(check(bytes)).toEqual({ losses: ["print"] })
    })
  })

  context("when only Adobe Reader was given rights in a file", () => {
    const withRights = () =>
      pdf((doc) => {
        const rights = doc.context.register(doc.context.obj(signature))
        doc.catalog.set(name("Perms"), doc.context.obj({ UR3: rights }))
      })

    it("doesn't call it signed", async () => {
      expect(check(await withRights())).toEqual({ losses: [] })
    })

    it("can take them out, so that Reader doesn't refuse the changed file", async () => {
      const doc = open(await withRights())
      dropReaderRights(doc)
      expect(doc.getTrailer().get("Root", "Perms", "UR3").isNull()).toBe(true)
    })
  })
})

describe("open", () => {
  it("leaves the document whole, to be saved", async () => {
    const bytes = await pdf((doc, page) => {
      const mask = image(doc, photo(40, 40, 1), [40, 40], { ColorSpace: "DeviceGray" })
      place(page, image(doc, photo(40, 40, 3), [40, 40], { SMask: mask }), 40, 40)
    })
    const saved = open(bytes).saveToBuffer("garbage=deduplicate,compress,objstms=yes")
    expect(outline(open(saved.asUint8Array().slice()))).toEqual(outline(open(bytes)))
  })
})
