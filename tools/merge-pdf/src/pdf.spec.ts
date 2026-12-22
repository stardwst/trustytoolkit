import {
  decodePDFRawStream,
  degrees,
  PDFBool,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFString,
  type PDFPage,
} from "@cantoo/pdf-lib"
import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { check, merge } from "./pdf.ts"

const name = PDFName.of

const pdf = async (build: (doc: PDFDocument, page: PDFPage) => void | Promise<void> = () => {}) => {
  const doc = await PDFDocument.create()
  await build(doc, doc.addPage([300, 200]))
  return doc
}

const withField = (value: string) =>
  pdf((doc, page) => {
    const field = doc.getForm().createTextField("name")
    field.setText(value)
    field.addToPage(page, { x: 20, y: 50, width: 150, height: 20 })
  })

const reading = (bytes: Uint8Array) => async () => bytes

const merged = async (...files: Uint8Array[]) =>
  PDFDocument.load(await merge(files.map((file) => reading(file))))

/** Everything a document draws, with text as pdf-lib writes it. */
const drawn = (doc: PDFDocument): string =>
  doc.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) =>
      object instanceof PDFRawStream
        ? [new TextDecoder("latin1").decode(decodePDFRawStream(object).decode())]
        : [],
    )
    .join("\n")

const hex = (text: string): string =>
  [...text].map((letter) => letter.charCodeAt(0).toString(16).toUpperCase()).join("")

const subtypes = (page: PDFPage | undefined): string[] =>
  page?.node
    .Annots()
    ?.asArray()
    .map((annotation) => String(page.doc.context.lookup(annotation)))
    .map((text) => /\/Subtype \/(\w+)/.exec(text)?.[1] ?? "") ?? []

describe("check", () => {
  context("when a file is a sound PDF", () => {
    it("lets it through", async () => {
      expect(await check(await (await pdf()).save())).toEqual({ signed: false })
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
      const doc = await pdf(async (_, page) => page.drawText("Hello"))
      const bytes = await doc.save({ useObjectStreams: false })
      for (const share of [0.1, 0.25, 0.5]) {
        // oxlint-disable-next-line no-await-in-loop
        expect(await check(bytes.subarray(0, bytes.length * share))).toEqual({ problem: "damaged" })
      }
    })
  })

  context("when a file needs a password", () => {
    it("says so", async () => {
      const doc = await pdf()
      await doc.encrypt({ userPassword: "secret", ownerPassword: "owner" })
      expect(await check(await doc.save())).toEqual({ problem: "password" })
    })
  })

  context("when a file opens without its password, but restricts changes", () => {
    it("treats it as protected", async () => {
      const doc = await pdf()
      await doc.encrypt({ userPassword: "", ownerPassword: "owner" })
      expect(await check(await doc.save())).toEqual({ problem: "password" })
    })
  })

  context("when a file is signed", () => {
    const withSignature = (value?: string) =>
      pdf((doc, page) => {
        const field = doc.context.register(
          doc.context.obj({
            Type: "Annot",
            Subtype: "Widget",
            FT: "Sig",
            T: PDFString.of("signature"),
            Rect: [0, 0, 0, 0],
            P: page.ref,
            ...(value === undefined ? {} : { V: { Type: "Sig", Name: PDFString.of(value) } }),
          }),
        )
        page.node.addAnnot(field)
        doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: [field], SigFlags: 3 }))
      })

    it("says so", async () => {
      expect(await check(await (await withSignature("Ann")).save())).toEqual({ signed: true })
    })

    it("doesn't count a place that is still waiting for a signature", async () => {
      expect(await check(await (await withSignature()).save())).toEqual({ signed: false })
    })
  })

  context("when a form leaves its looks to the PDF reader", () => {
    const withoutLooks = async (value: string) => {
      const doc = await withField(value)
      doc.catalog.getOrCreateAcroForm().dict.set(name("NeedAppearances"), PDFBool.True)
      return doc.save({ updateFieldAppearances: false })
    }

    it("lets it through if every letter can be drawn", async () => {
      expect(await check(await withoutLooks("José\nMüller"))).toEqual({ signed: false })
    })

    it("turns it away instead of losing a letter", async () => {
      expect(await check(await withoutLooks("Zażółć"))).toEqual({ problem: "form" })
    })
  })

  context("when a form is one that its reader draws by itself", () => {
    it("turns the file away", async () => {
      const doc = await pdf()
      const form = doc.context.obj({ Fields: [], XFA: PDFString.of("<xdp/>") })
      doc.catalog.set(name("AcroForm"), form)
      doc.catalog.set(name("NeedsRendering"), PDFBool.True)
      expect(await check(await doc.save())).toEqual({ problem: "form" })
    })
  })
})

describe("check of a file with layers", () => {
  const withLayer = async (hidden: boolean) => {
    const doc = await pdf()
    const layer = doc.context.register(
      doc.context.obj({ Type: "OCG", Name: PDFString.of("Notes") }),
    )
    const initial = { Order: [layer], OFF: hidden ? [layer] : [] }
    doc.catalog.set(name("OCProperties"), doc.context.obj({ OCGs: [layer], D: initial }))
    return doc.save()
  }

  context("when all of them are visible", () => {
    it("lets it through", async () => {
      expect(await check(await withLayer(false))).toEqual({ signed: false })
    })
  })

  context("when one is hidden", () => {
    it("turns the file away instead of revealing it", async () => {
      expect(await check(await withLayer(true))).toEqual({ problem: "layers" })
    })
  })
})

describe("merge", () => {
  it("joins every page of every file in the given order", async () => {
    const two = await pdf((doc) => void doc.addPage([400, 600]))
    const one = await PDFDocument.create()
    one.addPage([111, 222])
    const doc = await merged(await two.save(), await one.save(), await two.save())
    expect(doc.getPages().map((page) => page.getWidth())).toEqual([300, 400, 111, 300, 400])
  })

  it("keeps a page's size and rotation", async () => {
    const turned = await pdf((_, page) => page.setRotation(degrees(90)))
    const doc = await merged(await turned.save(), await turned.save())
    const page = doc.getPage(1)
    expect([page.getWidth(), page.getHeight(), page.getRotation().angle]).toEqual([300, 200, 90])
  })

  it("keeps links to websites", async () => {
    const linked = await pdf((doc, page) => {
      const link = doc.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [0, 0, 50, 20],
        A: { S: "URI", URI: PDFString.of("https://example.com") },
      })
      page.node.addAnnot(doc.context.register(link))
    })
    const doc = await merged(await linked.save(), await (await pdf()).save())
    expect(subtypes(doc.getPage(0))).toEqual(["Link"])
  })

  it("leaves the files as they were", async () => {
    const bytes = await (await withField("Ann")).save()
    const before = bytes.slice()
    await merged(bytes, bytes)
    expect(bytes).toEqual(before)
  })

  it("reports how far it is", async () => {
    const bytes = await (await pdf()).save()
    const report = vi.fn<(share: number) => void>()
    await merge([reading(bytes), reading(bytes), reading(bytes)], report)
    expect(report.mock.calls.flat()).toEqual([0.25, 0.5, 0.75, 1])
  })

  context("when files have forms with the same fields", () => {
    it("keeps what was filled into each, as a part of the page", async () => {
      const files = await Promise.all(["Ann", "Bob"].map(async (v) => (await withField(v)).save()))
      const doc = await merged(...files)
      expect(drawn(doc)).toContain(hex("Ann"))
      expect(drawn(doc)).toContain(hex("Bob"))
      expect(doc.getPages().flatMap(subtypes)).toEqual([])
      expect(doc.getForm().getFields()).toEqual([])
    })
  })

  context("when a field leaves its looks to the PDF reader", () => {
    it("draws its value", async () => {
      const filled = await withField("Old")
      const field = filled.getForm().getTextField("name")
      await filled.save()
      field.acroField.dict.set(name("V"), PDFString.of("New"))
      filled.catalog.getOrCreateAcroForm().dict.set(name("NeedAppearances"), PDFBool.True)
      const doc = await merged(await filled.save(), await filled.save())
      expect(drawn(doc)).toContain(hex("New"))
      expect(drawn(doc)).not.toContain(hex("Old"))
    })
  })

  context("when a field is hidden", () => {
    it("doesn't reveal it", async () => {
      const secret = await withField("Secret")
      const [widget] = secret.getForm().getTextField("name").acroField.getWidgets()
      await secret.save()
      widget?.dict.set(name("F"), secret.context.obj(2))
      const doc = await merged(await secret.save(), await (await pdf()).save())
      expect(drawn(doc)).not.toContain(hex("Secret"))
      expect(subtypes(doc.getPage(0))).toEqual([])
    })
  })

  context("when a file can't be used", () => {
    it("fails, rather than leave the file out", async () => {
      const bytes = await (await pdf()).save()
      await expect(merge([reading(bytes), reading(new Uint8Array())])).rejects.toThrow()
    })
  })
})
