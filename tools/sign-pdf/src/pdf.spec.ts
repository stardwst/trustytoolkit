import {
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFString,
  rgb,
  type PDFPage,
  type PDFRef,
} from "@cantoo/pdf-lib"
import { forTwo } from "@trustytoolkit/pdf/fixtures"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Art } from "./art.ts"
import { savesOf } from "./content.ts"
import { check, sign, type Drawing } from "./pdf.ts"

const name = PDFName.of

/** Files that pdf-lib didn't write. Each has one of the things that other writers make. */
const fixtures = import.meta.glob<string>("../fixtures/*.pdf", {
  query: "?inline",
  import: "default",
  eager: true,
})

const fixture = (file: string): Uint8Array => {
  const [, data = ""] = (fixtures[`../fixtures/${file}.pdf`] ?? "").split(",")
  return Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))
}

const pdf = async (build: (doc: PDFDocument, page: PDFPage) => void | Promise<void> = () => {}) => {
  const doc = await PDFDocument.create()
  await build(doc, doc.addPage([300, 200]))
  return doc
}

const art: Art = {
  paths: ["M0 0L100 0L100 40Z", "M0 0Q50 60 100 0Z"],
  box: { left: 0, top: 0, width: 100, height: 40 },
}

/** Something drawn 100 points wide, with its lower left corner at a point of the page. */
const at = (left: number, bottom: number, page = 0): Drawing => ({
  page,
  art,
  matrix: [1, 0, 0, -1, left, bottom + 40],
})

const signed = async (doc: PDFDocument, ...drawings: Drawing[]) =>
  PDFDocument.load(await sign(await doc.save(), drawings))

const latin = new TextDecoder("latin1")

const codeOf = (page: PDFPage): string => {
  const contents = page.node.lookupMaybe(name("Contents"), PDFArray)
  if (contents === undefined) return ""
  return contents
    .asArray()
    .map((_, index) => contents.lookup(index))
    .filter((stream) => stream instanceof PDFRawStream)
    .map((stream) => latin.decode(decodePDFRawStream(stream).decode()))
    .join("\n")
}

const withField = (background: boolean) =>
  pdf((doc, page) => {
    const field = doc.getForm().createTextField("name")
    field.setText("Ann")
    field.addToPage(page, {
      x: 20,
      y: 50,
      width: 150,
      height: 20,
      borderWidth: 0,
      ...(background ? { backgroundColor: rgb(1, 1, 0) } : { backgroundColor: undefined }),
    })
    if (!background) {
      const [widget] = field.acroField.getWidgets()
      widget?.dict.lookup(name("MK"), PDFDict).delete(name("BG"))
      widget?.dict.set(
        name("AP"),
        doc.context.obj({
          N: doc.context.register(
            doc.context.stream("/Tx BMC BT 0 g (f) Tj ET EMC", {
              Type: "XObject",
              Subtype: "Form",
              BBox: [0, 0, 150, 20],
            }),
          ),
        }),
      )
    }
  })

const fieldNames = (doc: PDFDocument) =>
  doc
    .getForm()
    .getFields()
    .map((field) => field.getName())

const withSignature = (value?: string) =>
  pdf((doc, page) => {
    const field = doc.context.register(
      doc.context.obj({
        Type: "Annot",
        Subtype: "Widget",
        FT: "Sig",
        T: PDFString.of("signature"),
        Rect: [20, 20, 120, 60],
        P: page.ref,
        ...(value === undefined ? {} : { V: { Type: "Sig", Name: PDFString.of(value) } }),
      }),
    )
    page.node.addAnnot(field)
    doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: [field], SigFlags: 3 }))
  })

describe("check", () => {
  context("when a file is a sound PDF", () => {
    it("says how many pages it has", async () => {
      const doc = await pdf((built) => void built.addPage())
      expect(await check(await doc.save())).toEqual({ pages: 2, warnings: [], covers: [] })
    })
  })

  context("when a file isn't a PDF, whatever it is called", () => {
    it("says so", async () => {
      expect(await check(new TextEncoder().encode("<html></html>"))).toEqual({ problem: "format" })
      expect(await check(new Uint8Array())).toEqual({ problem: "format" })
    })
  })

  context("when nothing can be made of a file", () => {
    it("says that it is damaged", async () => {
      const bytes = new TextEncoder().encode("%PDF-1.7 cut")
      expect(await check(bytes)).toEqual({ problem: "damaged" })
    })
  })

  context("when a file needs a password, to open it or to change it", () => {
    it.each(["secret", ""])("says so (%j)", async (userPassword) => {
      const doc = await pdf()
      await doc.encrypt({ userPassword, ownerPassword: "owner" })
      expect(await check(await doc.save())).toEqual({ problem: "password" })
    })
  })

  context("when a file is a cover page around others", () => {
    it("turns it away", async () => {
      const doc = await pdf()
      doc.catalog.set(name("Collection"), doc.context.obj({ Type: "Collection" }))
      expect(await check(await doc.save())).toEqual({ problem: "portfolio" })
    })
  })

  context("when a form is one that its reader draws by itself", () => {
    it("turns it away", async () => {
      const doc = await pdf()
      const form = doc.context.obj({ Fields: [], XFA: PDFString.of("<xdp/>") })
      doc.catalog.set(name("AcroForm"), form)
      doc.catalog.set(name("NeedsRendering"), PDFBool.True)
      expect(await check(await doc.save())).toEqual({ problem: "form" })
    })
  })

  context("when a file has a digital signature", () => {
    it("warns about it", async () => {
      const doc = await withSignature("Ann")
      expect(await check(await doc.save())).toEqual({ pages: 1, warnings: ["signed"], covers: [] })
    })

    it.each([true, false])(
      "doesn't take the field for one without, if a part of it is signed (which says so: %s)",
      async (saysSo) => {
        const doc = await withSignature("Ann")
        const part = doc.getPage(0).node.Annots()?.get(0) as PDFRef
        const field = doc.context.register(doc.context.obj({ FT: "Sig", Kids: [part] }))
        const shown = doc.context.lookup(part, PDFDict)
        shown.delete(name("FT"))
        if (saysSo) shown.set(name("Parent"), field)
        doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: [field] }))
        expect(await check(await doc.save())).toMatchObject({ warnings: ["signed"] })
      },
    )
  })

  context("when a file has a place for a digital signature", () => {
    it("warns that a picture doesn't fill it", async () => {
      const doc = await withSignature()
      expect(await check(await doc.save())).toEqual({
        pages: 1,
        warnings: ["unsigned"],
        covers: [],
      })
    })

    it("still does if another one with the same name and place is signed", async () => {
      const file = await check(await (await forTwo()).save())
      expect(file).toMatchObject({ warnings: ["signed", "unsigned"] })
    })
  })
})

describe("check, on a form that unlocks features of Adobe Reader", () => {
  it("warns that they are likely to be switched off", async () => {
    expect(await check(fixture("usage-rights"))).toEqual({
      pages: 3,
      warnings: ["rights"],
      covers: [],
    })
  })

  it("knows the older kind of the rights too", async () => {
    const doc = await pdf()
    doc.catalog.set(name("Perms"), doc.context.obj({ UR: { Type: "Sig" } }))
    expect(await check(await doc.save())).toEqual({ pages: 1, warnings: ["rights"], covers: [] })
  })
})

describe("check, on what lies on top of a page", () => {
  /** A page with one annotation, 100 by 40 points, which paints with `code`. */
  const annotated = async (entries: Record<string, string | number | number[]>, code?: string) => {
    const doc = await pdf((built, page) => {
      const appearance = code
        ? {
            AP: {
              N: built.context.register(
                built.context.stream(code, {
                  Type: "XObject",
                  Subtype: "Form",
                  BBox: [0, 0, 100, 40],
                }),
              ),
            },
          }
        : {}
      const annotation = built.context.obj({
        Type: "Annot",
        Rect: [20, 20, 120, 60],
        ...entries,
        ...appearance,
      })
      page.node.addAnnot(built.context.register(annotation))
    })
    const result = await check(await doc.save())
    return "covers" in result ? result.covers : result
  }

  const there = [{ page: 0, box: { left: 20, top: 20, width: 100, height: 40 } }]

  it("finds the white box of a text typed onto a page", async () => {
    const result = await check(fixture("text-box"))
    expect(result).toMatchObject({
      covers: [{ page: 0, box: { left: 60, top: 600, width: 500, height: 100 } }],
    })
  })

  it("finds a stamp", async () => {
    expect(await annotated({ Subtype: "Stamp" }, "1 0 0 rg 0 0 100 40 re f")).toEqual(there)
  })

  it("finds a note, which readers show as an icon", async () => {
    expect(await annotated({ Subtype: "Text" })).toEqual(there)
  })

  context("when what is below shows through", () => {
    it.each([
      ["text with no background", { Subtype: "FreeText" }, "BT /F1 9 Tf (a) Tj ET"],
      ["a highlight", { Subtype: "Highlight" }, "1 1 0 rg 0 0 100 40 re f"],
      ["a hidden stamp", { Subtype: "Stamp", F: 2 }, "0 0 100 40 re f"],
      ["a field, which signing sees to", { Subtype: "Widget" }, "0 0 100 40 re f"],
    ])("leaves out %s", async (_, entries, code) => {
      expect(await annotated(entries, code)).toEqual([])
    })
  })

  context("when a page's annotations can't be made sense of", () => {
    it("still takes the file", async () => {
      const doc = await pdf((_, page) => page.node.set(name("Annots"), name("None")))
      expect(await check(await doc.save())).toEqual({ pages: 1, warnings: [], covers: [] })
    })
  })

  context("when a digital signature has a box", () => {
    it("finds it, as it stays on top", async () => {
      const doc = await pdf((built, page) => {
        const appearance = built.context.stream("0 0 100 40 re f", {
          Type: "XObject",
          Subtype: "Form",
          BBox: [0, 0, 100, 40],
        })
        const field = built.context.obj({
          Type: "Annot",
          Subtype: "Widget",
          FT: "Sig",
          V: { Type: "Sig" },
          Rect: [20, 20, 120, 60],
          AP: { N: built.context.register(appearance) },
        })
        page.node.addAnnot(built.context.register(field))
      })
      expect(await check(await doc.save())).toMatchObject({ covers: there })
    })
  })
})

describe("sign", () => {
  it("leaves every byte of the file as it was, and adds to its end", async () => {
    const bytes = await (await withField(false)).save()
    const result = await sign(bytes, [at(20, 120)])
    expect(result.subarray(0, bytes.length)).toEqual(bytes)
    expect(result.length - bytes.length).toBeLessThan(5000)
  })

  it("draws on the pages that were chosen, and on no others", async () => {
    const doc = await pdf((built) => void built.addPage([300, 200]))
    const result = await signed(doc, at(10, 20, 1), at(150, 20, 1))
    const [first, second] = result.getPages().map(codeOf)
    expect(first).not.toContain("/Signature")
    expect(second?.match(/\/Signature\S* Do/g)).toHaveLength(2)
    expect(second).toContain("1 0 0 -1 10 60 cm")
    expect(second).toContain("1 0 0 -1 150 60 cm")
  })

  it("stores a signature once, however often it is used", async () => {
    const result = await signed(await pdf(), at(10, 20), at(150, 20), at(10, 120))
    const drawings = result.context
      .enumerateIndirectObjects()
      .filter(([, object]) => String(object).includes("/Subtype /Form"))
    expect(drawings).toHaveLength(1)
  })

  it("draws outlines, not a picture", async () => {
    const result = await signed(await pdf(), at(10, 20))
    const drawing = result.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .find((object) => String(object).includes("/Subtype /Form"))
    if (!(drawing instanceof PDFRawStream)) expect.fail()
    const code = latin.decode(decodePDFRawStream(drawing).decode())
    expect(code.split(/\s+/)).toEqual(expect.arrayContaining(["m", "l", "c", "h", "f"]))
  })

  it("keeps a page's size and rotation", async () => {
    const result = await signed(await pdf((_, page) => page.setRotation(degrees(90))), at(10, 20))
    const page = result.getPage(0)
    expect([page.getWidth(), page.getHeight(), page.getRotation().angle]).toEqual([300, 200, 90])
  })

  it("keeps attachments and the document's details", async () => {
    const doc = await pdf(async (built) => {
      built.setTitle("Lease")
      await built.attach(new Uint8Array([1]), "invoice.xml", { mimeType: "text/xml" })
    })
    const result = await signed(doc, at(10, 20))
    expect(result.getTitle()).toBe("Lease")
    expect(result.catalog.lookup(name("Names"), PDFDict).has(name("EmbeddedFiles"))).toBe(true)
  })

  context("when a page leaves its coordinates changed", () => {
    it("restores them first, so that the signature doesn't move", async () => {
      const doc = await pdf((built, page) => {
        const contents = built.context.stream("q 0.5 0 0 0.5 0 0 cm q 2 0 0 2 0 0 cm (q) pop")
        page.node.set(name("Contents"), built.context.register(contents))
      })
      const code = codeOf((await signed(doc, at(10, 20))).getPage(0))
      const [before = ""] = code.split("/Signature")
      const count = (operator: string) =>
        before
          .replace("(q)", "")
          .split(/\s+/)
          .filter((part) => part === operator).length
      // Only the one that belongs to the signature itself is open.
      expect(count("q") - count("Q")).toBe(1)
    })
  })

  context.each(["stray-restore", "restore-in-comment"])(
    "when another writer left a page unbalanced (%s)",
    (file) => {
      it("restores every save that is open, before it draws", async () => {
        const result = await PDFDocument.load(await sign(fixture(file), [at(10, 20)]))
        const [before = ""] = codeOf(result.getPage(0)).split("/Signature")
        // Only the one that belongs to the signature itself is open, and no Q was without a q.
        expect(savesOf(before)).toEqual({ open: 1, stray: [] })
      })
    },
  )

  context("when the end of the file is broken", () => {
    it("writes the file anew, so that readers find the signature", async () => {
      const bytes = await (await pdf()).save()
      const text = latin.decode(bytes).replace(/startxref\s+\d+/, "startxref\n5")
      const broken = Uint8Array.from(text, (letter) => letter.charCodeAt(0))
      const result = await sign(broken, [at(10, 20)])
      expect(codeOf((await PDFDocument.load(result)).getPage(0))).toContain("/Signature")
      expect(latin.decode(result).match(/startxref/g)).toHaveLength(1)
    })
  })

  context("when the file can't be read", () => {
    it("fails", async () => {
      await expect(sign(new Uint8Array(), [at(0, 0)])).rejects.toThrow()
    })
  })
})

describe("signing over a form", () => {
  it("leaves the fields to be filled in", async () => {
    const result = await signed(await withField(true), at(20, 120))
    expect(result.getForm().getTextField("name").getText()).toBe("Ann")
  })

  it("leaves a field alone if the signature shows through it", async () => {
    const result = await signed(await withField(false), at(20, 40))
    expect(fieldNames(result)).toEqual(["name"])
  })

  context("when a field would cover the signature", () => {
    it("makes the field a part of the page, below the signature", async () => {
      const result = await signed(await withField(true), at(20, 40))
      const code = codeOf(result.getPage(0))
      expect(code.indexOf("/Field")).toBeGreaterThan(-1)
      expect(code.indexOf("/Field")).toBeLessThan(code.indexOf("/Signature"))
      expect(fieldNames(result)).toEqual([])
      expect(result.getPage(0).node.Annots()?.size()).toBe(0)
    })

    it("only takes the background away if the reader draws the field", async () => {
      const doc = await withField(true)
      doc.catalog.getOrCreateAcroForm().dict.set(name("NeedAppearances"), PDFBool.True)
      const result = await signed(doc, at(20, 40))
      const field = result.getForm().getTextField("name")
      expect(field.getText()).toBe("Ann")
      expect(String(field.acroField.dict)).not.toContain("/BG")
    })
  })

  context("when the field shows a digital signature", () => {
    it("doesn't touch it", async () => {
      const result = await signed(await withSignature("Ann"), at(20, 20))
      expect(result.getPage(0).node.Annots()?.size()).toBe(1)
    })
  })
})
