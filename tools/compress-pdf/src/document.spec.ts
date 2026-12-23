import { PDFDocument, PDFString } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { check, dropReaderRights, open } from "./document.ts"
import { name, pdf } from "./fixtures.ts"

const signature = { Type: "Sig", ByteRange: [0, 1, 2, 3], Contents: PDFString.of("signature") }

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
