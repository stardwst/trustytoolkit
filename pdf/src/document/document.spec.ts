import { PDFBool, PDFName, PDFString } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { check } from "./document.ts"
import { pdf, sample, save, sign } from "./fixtures.ts"

const name = PDFName.of
const sound = { pages: 1, signed: false, rights: false, attachments: false }

describe("check", () => {
  context("when a file is a sound PDF", () => {
    it("says how many pages it has", async () => {
      expect(await check(await save(await pdf(3)))).toEqual({ ...sound, pages: 3 })
    })
  })

  context("when a file isn't a PDF, whatever it is called", () => {
    it("says so", async () => {
      expect(await check(new TextEncoder().encode("<html></html>"))).toEqual({ problem: "format" })
      expect(await check(new Uint8Array())).toEqual({ problem: "format" })
    })
  })

  context("when a file is cut off", () => {
    it("says that it is damaged", async () => {
      const bytes = await (await pdf(1)).save({ useObjectStreams: false })
      for (const share of [0.1, 0.25, 0.5]) {
        // oxlint-disable-next-line no-await-in-loop
        expect(await check(bytes.subarray(0, bytes.length * share))).toEqual({ problem: "damaged" })
      }
    })
  })

  context("when a file is protected", () => {
    it.each([
      ["needs a password", "secret"],
      ["only restricts changes", ""],
    ])("says so if it %s", async (_, userPassword) => {
      const doc = await pdf(1)
      await doc.encrypt({ userPassword, ownerPassword: "owner" })
      expect(await check(await save(doc))).toEqual({ problem: "password" })
    })
  })

  context("when a file is signed", () => {
    it("says so, but not for a place that still waits for a signature", async () => {
      const signed = await pdf(1, (doc, [page]) => page && sign(doc, page, "Ann"))
      const empty = await pdf(1, (doc, [page]) => page && sign(doc, page))
      expect(await check(await save(signed))).toEqual({ ...sound, signed: true })
      expect(await check(await save(empty))).toEqual(sound)
    })
  })

  context("when other files are attached", () => {
    const withAttachment = () => pdf(1, (doc) => doc.attach(new Uint8Array([1]), "invoice.xml"))

    it("says so", async () => {
      expect(await check(await save(await withAttachment()))).toEqual({
        ...sound,
        attachments: true,
      })
    })

    it("turns the file away if they are what it is about", async () => {
      const doc = await withAttachment()
      doc.catalog.set(name("Collection"), doc.context.obj({ Type: "Collection" }))
      expect(await check(await save(doc))).toEqual({ problem: "portfolio" })
    })
  })

  context("when a form is one that its reader draws by itself", () => {
    it("turns the file away", async () => {
      const doc = await pdf(1, ({ catalog, context: objects }) => {
        const form = objects.obj({ Fields: [], XFA: PDFString.of("<xdp/>") })
        catalog.set(name("AcroForm"), form)
        catalog.set(name("NeedsRendering"), PDFBool.True)
      })
      expect(await check(await save(doc))).toEqual({ problem: "form" })
    })
  })

  context("when a part has a flaw that readers pass over", () => {
    it.each([
      "odd-annotation.pdf",
      "odd-annotations.pdf",
      "odd-bookmark.pdf",
      "odd-field.pdf",
      "odd-font.pdf",
      "odd-form.pdf",
      "odd-outlines.pdf",
    ])("takes the file: %s", async (file) => {
      expect(await check(await sample(file))).toMatchObject({
        signed: false,
        rights: false,
        attachments: false,
      })
    })
  })

  context("when a part that a tool would keep is there but can't be read", () => {
    it.each([
      "unreadable-form.pdf",
      "unreadable-outlines.pdf",
      "unreadable-annotations.pdf",
      "unreadable-object-stream.pdf",
      "stray-words-object-stream.pdf",
    ])("says that it is damaged, rather than lose it: %s", async (file) => {
      expect(await check(await sample(file))).toEqual({ problem: "damaged" })
    })

    it.each(["unreadable-annotation.pdf", "unreadable-bookmark.pdf", "unreadable-field.pdf"])(
      "does so too if it is only one of many: %s",
      async (file) => {
        expect(await check(await sample(file))).toEqual({ problem: "damaged" })
      },
    )

    it("takes the same object stream when all of it can be read", async () => {
      expect(await check(await sample("object-stream.pdf"))).toEqual({ ...sound, pages: 2 })
    })
  })
})
