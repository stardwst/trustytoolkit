import {
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
  type PDFObject,
  type PDFPage,
  type PDFRef,
} from "@cantoo/pdf-lib"
import { bytesOf, contentOf, sample, sign } from "@trustytoolkit/pdf/fixtures"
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
  PDFDocument.load(await bytesOf(await merge(files.map((file) => reading(file)))))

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
      expect(await check(await (await pdf()).save())).toEqual({ losses: [] })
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
      expect(await check(await (await withSignature("Ann")).save())).toEqual({
        losses: ["signature"],
      })
    })

    it("doesn't count a place that is still waiting for a signature", async () => {
      expect(await check(await (await withSignature()).save())).toEqual({ losses: [] })
    })
  })

  context("when a reader may show a page that pdf-lib doesn't see", () => {
    it("turns the file away instead of losing the page", async () => {
      const doc = await pdf((built) => {
        const page = { Parent: built.catalog.get(name("Pages")), MediaBox: [0, 0, 300, 200] }
        built.catalog
          .Pages()
          .Kids()
          .push(built.context.register(built.context.obj(page)))
      })
      expect(await check(await doc.save())).toEqual({ problem: "damaged" })
    })
  })

  context("when a picture is missing", () => {
    it("says that the file is damaged", async () => {
      const doc = await pdf((built, page) => {
        page.node.newXObject("Image", built.context.nextRef())
      })
      expect(await check(await doc.save())).toEqual({ problem: "damaged" })
    })
  })

  context("when other files are attached", () => {
    const withAttachment = () =>
      pdf((doc) => doc.attach(new Uint8Array([1]), "invoice.xml", { mimeType: "text/xml" }))

    it("says that they will be lost", async () => {
      expect(await check(await (await withAttachment()).save())).toEqual({
        losses: ["attachments"],
      })
    })

    it("turns the file away if they are what it is about", async () => {
      const doc = await withAttachment()
      doc.catalog.set(name("Collection"), doc.context.obj({ Type: "Collection" }))
      expect(await check(await doc.save())).toEqual({ problem: "portfolio" })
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

describe("check of a file with flaws", () => {
  context("when an optional entry isn't what it should be", () => {
    it.each([
      "wrong-form-empty-array.pdf",
      "wrong-names-empty-array.pdf",
      "wrong-linked-files-dictionary.pdf",
      "wrong-outlines-empty-array.pdf",
      "wrong-rotation-missing.pdf",
    ])("takes it for one that isn't there: %s", async (file) => {
      expect(await check(await sample(file))).toEqual({ losses: [] })
    })
  })

  context("when something that a merge leaves behind can't be read", () => {
    it.each(["unreadable-outlines.pdf", "unreadable-bookmark.pdf"])(
      "lets the file through: %s",
      async (file) => {
        expect(await check(await sample(file))).toEqual({ losses: [] })
      },
    )
  })

  context("when something that a merge would keep can't be read", () => {
    it.each([
      "unreadable-annotation.pdf",
      "unreadable-annotations.pdf",
      "unreadable-field.pdf",
      "unreadable-form.pdf",
      "unreadable-object-stream.pdf",
      // Copied as it is, it would lead to whatever has those numbers in the merged file.
      "unreadable-state.pdf",
    ])("says that the file is damaged, rather than lose it: %s", async (file) => {
      expect(await check(await sample(file))).toEqual({ problem: "damaged" })
    })
  })
})

describe("check of a file with layers", () => {
  type Layer = { hidden?: boolean; policy?: string; onScreen?: string }

  const withLayer = async ({ hidden = false, policy = "AnyOn", onScreen = "ON" }: Layer = {}) => {
    const doc = await pdf()
    const layer = doc.context.register(
      doc.context.obj({
        Type: "OCG",
        Name: PDFString.of("Notes"),
        Usage: { View: { ViewState: onScreen } },
      }),
    )
    doc.context.register(doc.context.obj({ Type: "OCMD", OCGs: [layer], P: policy }))
    const automatic = { Event: "View", Category: ["View"], OCGs: [layer] }
    const initial = { Order: [layer], OFF: hidden ? [layer] : [], AS: [automatic] }
    doc.catalog.set(name("OCProperties"), doc.context.obj({ OCGs: [layer], D: initial }))
    return doc.save()
  }

  context("when all of them are visible", () => {
    it("lets it through", async () => {
      expect(await check(await withLayer())).toEqual({ losses: [] })
    })
  })

  context("when one is hidden", () => {
    it("turns the file away instead of revealing it", async () => {
      expect(await check(await withLayer({ hidden: true }))).toEqual({ problem: "layers" })
    })
  })

  context("when something shows only while a layer is off", () => {
    it("turns the file away", async () => {
      expect(await check(await withLayer({ policy: "AllOff" }))).toEqual({ problem: "layers" })
    })
  })

  context("when a layer is only for printing", () => {
    it("turns the file away", async () => {
      expect(await check(await withLayer({ onScreen: "OFF" }))).toEqual({ problem: "layers" })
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

  context("when a stream's length is an object of its own", () => {
    /** What is between the words that a program without pdf-lib would look for. */
    const streamsIn = (file: Uint8Array): string[] =>
      Buffer.from(file)
        .toString("latin1")
        .split(/(?<!end)stream\n/)
        .slice(1)
        .flatMap((part) => part.split("\nendstream").slice(0, 1))

    it("keeps every byte, also a last one that looks like the end of a line", async () => {
      const source = await sample("indirect-length.pdf")
      const stream = streamsIn(source).find((text) => text.endsWith("\r"))
      expect(stream).toBeDefined()
      const file = await merge([reading(source), reading(source)])
      expect(streamsIn(await bytesOf(file))).toContain(stream)
    })

    it("finds its end, also if its text says that it is a stream", async () => {
      const doc = await merged(await sample("word-stream-wrong-length.pdf"))
      expect(drawn(doc)).toContain("BT /F1 18 Tf 20 100 Td (Upstream) Tj ET")
    })
  })

  context("when a reference gets the generation wrong", () => {
    it.each([
      "generation-in-reference.pdf",
      "generation-in-object.pdf",
      "generation-left-over.pdf",
    ])("keeps the object that has its number, in %s", async (file) => {
      expect(subtypes((await merged(await sample(file))).getPage(0))).toEqual(["Square"])
    })
  })

  context("when an object has a flaw that readers pass over", () => {
    const partOf = (doc: PDFDocument, page: number, ...path: string[]) =>
      path.reduce<PDFObject | undefined>((object, key) => {
        const dict = object instanceof PDFRawStream ? object.dict : object
        return dict instanceof PDFDict ? dict.lookup(name(key)) : undefined
      }, doc.getPage(page).node)

    it("still leads to what it did in its own file", async () => {
      const file = await sample("odd-annotation.pdf")
      const doc = await merged(await (await pdf()).save(), file)
      const note = doc.getPage(1).node.Annots()?.lookup(0, PDFDict)
      expect(String(note?.lookup(name("AP"), PDFDict).lookup(name("N")))).toContain(
        "/BBox [ 0 0 150 60 ]",
      )
    })

    it("keeps the numbers that readers don't agree on as they are", async () => {
      const file = await merge([async () => sample("odd-numbers.pdf")])
      const text = Buffer.from(await bytesOf(file)).toString("latin1")
      expect(text).toContain("/MediaBox [ 0 0 3-00 200 ]")
      expect(text).toContain("/BBox [ 0 0 60.5.5 --60 ]")
    })

    it("does so for a font whose name has a space", async () => {
      const doc = await merged(await (await pdf()).save(), await sample("odd-font.pdf"))
      const encoding = partOf(doc, 1, "Resources", "Font", "F1", "Encoding")
      expect(String(encoding)).toContain("/Differences [ 79 /Q ]")
    })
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

  context("when the PDF reader has to draw a form", () => {
    const leftToReader = async (doc: PDFDocument) => {
      // pdf-lib has already drawn the fields, with "?" for the letters it doesn't have.
      doc
        .getForm()
        .getFields()
        .flatMap(({ acroField }) => acroField.getWidgets())
        .forEach(({ dict }) => dict.delete(name("AP")))
      doc.catalog.getOrCreateAcroForm().dict.set(name("NeedAppearances"), PDFBool.True)
      return doc.save({ updateFieldAppearances: false })
    }
    const texts = (doc: PDFDocument) =>
      doc
        .getForm()
        .getFields()
        .map((field) => [field.getName(), doc.getForm().getTextField(field.getName()).getText()])

    it("keeps what a signature looks like, but not what it said about who signed", async () => {
      const doc = await withField("Καλημέρα")
      const [text] = doc.getForm().getFields()
      sign(doc, doc.getPage(0), "Ann")
      // As many programs write it: what it is in a field, and who signed in the part on the page.
      const part = doc.getPage(0).node.Annots()?.get(1) as PDFRef
      const field = doc.context.register(doc.context.obj({ FT: "Sig", Kids: [part] }))
      const shown = doc.context.lookup(part, PDFDict)
      shown.set(name("V"), doc.context.register(shown.lookup(name("V"), PDFDict)))
      shown.delete(name("FT"))
      shown.set(name("Parent"), field)
      const fields = doc.catalog.getAcroForm()?.dict.lookup(name("Fields"), PDFArray)
      fields?.set(0, field)
      if (text) fields?.push(text.ref)
      const file = await merged(await leftToReader(doc))
      expect(texts(file)).toEqual([["File 1.name", "Καλημέρα"]])
      expect(subtypes(file.getPage(0))).toEqual(["Widget", "Stamp"])
      expect(contentOf(file)).not.toContain("(Ann)")
    })

    it.each([
      ["Polish", "Zażółć gęślą jaźń"],
      ["Russian", "Съешь ещё булок"],
      ["Greek", "Καλημέρα κόσμε"],
      ["Japanese", "日本語"],
      ["Hebrew", "שלום"],
    ])("keeps every letter in %s", async (_, text) => {
      const bytes = await leftToReader(await withField(text))
      expect(await check(bytes)).toEqual({ losses: [] })
      const doc = await merged(bytes, await (await pdf()).save())
      expect(texts(doc)).toEqual([["File 1.name", text]])
      expect(doc.getPage(0).node.Annots()?.lookup(0)?.toString()).not.toContain("/AP")
      expect(String(doc.catalog.getAcroForm()?.dict)).toContain("/NeedAppearances true")
    })

    it("keeps fields with the same name in two files apart", async () => {
      const one = await leftToReader(await withField("Łódź"))
      const two = await leftToReader(await withField("Gdańsk"))
      expect(texts(await merged(one, two))).toEqual([
        ["File 1.name", "Łódź"],
        ["File 2.name", "Gdańsk"],
      ])
    })

    it("keeps their fonts apart too", async () => {
      const withFont = async (font: string) => {
        const doc = await withField("Łódź")
        const resources = { Font: { Same: { Type: "Font", Subtype: "Type1", BaseFont: font } } }
        doc.catalog.getOrCreateAcroForm().dict.set(name("DR"), doc.context.obj(resources))
        const { dict } = doc.getForm().getTextField("name").acroField
        dict.set(name("DA"), PDFString.of("/Same 12 Tf 0 g"))
        return leftToReader(doc)
      }
      const doc = await merged(await withFont("Courier"), await withFont("Times-Roman"))
      const used = doc
        .getForm()
        .getFields()
        .map(({ acroField }) => acroField.getDefaultAppearance())
      expect(used).toEqual(["/Same 12 Tf 0 g", "/Same_2 12 Tf 0 g"])
      const fonts = String(doc.catalog.getAcroForm()?.dict.lookup(name("DR")))
      expect(fonts).toMatch(/\/Same\s[^]*Courier[^]*\/Same_2\s[^]*Times-Roman/)
    })

    it("leaves a password covered", async () => {
      const secret = await withField("Secret")
      secret.getForm().getTextField("name").enablePassword()
      const bytes = await leftToReader(secret)
      const doc = await merged(bytes, bytes)
      expect(doc.getForm().getTextField("File 2.name").isPassword()).toBe(true)
    })

    it("still makes a plain part of the page of a form that can be drawn", async () => {
      const live = await leftToReader(await withField("Łódź"))
      const flat = await (await withField("Ann")).save()
      const doc = await merged(live, flat)
      expect(doc.getPages().map(subtypes)).toEqual([["Widget"], []])
      expect(drawn(doc)).toContain(hex("Ann"))
    })
  })

  context("when a field lies over something that readers show above the page", () => {
    type Below = (doc: PDFDocument, page: PDFPage) => void
    const annotation = (Subtype: string, x: number): Below => {
      return (doc, { node }) => {
        const Rect = [x, 40, x + 60, 80]
        const added = doc.context.obj({ Type: "Annot", Subtype, Rect, F: 4 })
        node.addAnnot(doc.context.register(added))
      }
    }
    const signature: Below = (doc, page) => {
      sign(doc, page, "Ann")
      const field = page.node.Annots()?.lookup(0, PDFDict)
      field?.set(name("Rect"), doc.context.obj([20, 40, 80, 80]))
    }
    /** A field with the text "on top", over something that is there before it. */
    const withBelow = async (put: Below) => {
      const doc = await withField("on top")
      const page = doc.getPage(0)
      const field = page.node.Annots()?.get(0) as PDFRef
      page.node.set(name("Annots"), doc.context.obj([]))
      put(doc, page)
      page.node.addAnnot(field)
      return merged(await doc.save())
    }

    it.each<[string, Below]>([
      ["a signature", signature],
      ["a stamp", annotation("Stamp", 20)],
      ["a highlight", annotation("Highlight", 20)],
    ])("keeps it above %s, but only as a picture", async (_, put) => {
      const page = (await withBelow(put)).getPage(0)
      const shown = page.node.Annots()?.lookup(1, PDFDict)
      expect(subtypes(page)).toHaveLength(2)
      expect(shown?.lookup(name("Subtype"))).toBe(name("Stamp"))
      expect(["FT", "T", "V", "DA", "Parent"].filter((key) => shown?.has(name(key)))).toEqual([])
      const look = shown?.lookup(name("AP"), PDFDict).lookup(name("N")) as PDFRawStream
      const code = new TextDecoder("latin1").decode(decodePDFRawStream(look).decode())
      expect(code).toContain(hex("on top"))
    })

    it.each<[string, Below]>([
      ["a link", annotation("Link", 20)],
      ["a stamp next to it", annotation("Stamp", 200)],
    ])("makes it a part of the page where there is only %s", async (_, put) => {
      const page = (await withBelow(put)).getPage(0)
      expect(subtypes(page)).toHaveLength(1)
      expect(page.node.Resources()?.lookup(name("XObject"), PDFDict).keys()).toHaveLength(1)
    })
  })

  context("when a field with a value isn't a part of the form", () => {
    it("keeps the field", async () => {
      const orphan = await pdf((built, page) => {
        const field = { Type: "Annot", Subtype: "Widget", FT: "Tx", Rect: [20, 50, 120, 70] }
        const value = PDFString.of("Orphan")
        page.node.addAnnot(built.context.register(built.context.obj({ ...field, V: value })))
      })
      const doc = await merged(await orphan.save(), await (await pdf()).save())
      expect(doc.getForm().getTextField("File 1.Field 1").getText()).toBe("Orphan")
    })
  })

  context("when a page leaves its coordinates changed", () => {
    it("keeps the fields as they are, so that they don't move", async () => {
      const changed = await withField("Ann")
      const contents = changed.context.stream("q 0.5 0 0 0.5 0 0 cm q")
      changed.getPage(0).node.set(name("Contents"), changed.context.register(contents))
      const doc = await merged(await changed.save(), await (await pdf()).save())
      expect(subtypes(doc.getPage(0))).toEqual(["Widget"])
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

  context("when a choice is stored as a code", () => {
    it("draws what the person saw", async () => {
      const chosen = await pdf((doc, page) => {
        const field = doc.getForm().createDropdown("country")
        const stored = PDFHexString.fromText("DE")
        field.acroField.setOptions([{ value: stored, display: PDFHexString.fromText("Germany") }])
        field.addToPage(page, { x: 20, y: 50, width: 150, height: 20 })
        field.acroField.dict.set(name("V"), stored)
        doc.catalog.getOrCreateAcroForm().dict.set(name("NeedAppearances"), PDFBool.True)
      })
      const bytes = await chosen.save({ updateFieldAppearances: false })
      expect(drawn(await merged(bytes, bytes))).toContain(hex("Germany"))
    })
  })

  context("when a long document links each page to the next", () => {
    // This is about long chains, not speed, and a busy computer needs a while for so many pages.
    it("merges it", { timeout: 60_000 }, async () => {
      const book = await PDFDocument.create()
      const pages = Array.from({ length: 2000 }, () => book.addPage([300, 200]))
      pages.slice(1).forEach((next, index) => {
        const link = { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], Dest: [next.ref, "Fit"] }
        pages[index]?.node.addAnnot(book.context.register(book.context.obj(link)))
      })
      const bytes = await book.save()
      expect(await check(bytes)).toEqual({ losses: [] })
      expect((await merged(bytes, bytes)).getPageCount()).toBe(4000)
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
