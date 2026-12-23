import { PDFRef, PDFString, type PDFDocument, type PDFPage } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import * as mupdf from "mupdf"

import { compress, type Strength } from "./compress.ts"
import { open } from "./document.ts"
import { drawing, type Content, image, name, pdf, photo, place } from "./fixtures.ts"

const side = 800

const jpeg = (data: Uint8Array, components: 1 | 3 | 4): Uint8Array => {
  const { DeviceGray, DeviceRGB, DeviceCMYK } = mupdf.ColorSpace
  const space = { 1: DeviceGray, 3: DeviceRGB, 4: DeviceCMYK }[components]
  const pixmap = new mupdf.Pixmap(space, [0, 0, side, side], false)
  pixmap.getPixels().set(data)
  return pixmap.asJPEG(95)
}

/** A page with one image, 800 pixels wide and drawn two inches wide. */
const withImage = (data: Uint8Array, content: Content = {}) =>
  pdf((doc, page) => place(page, image(doc, data, [side, side], content), 144, 144))

const compressed = async (bytes: Uint8Array, strength: Strength = "balanced") => {
  const result = await compress(bytes, strength)
  if (result === undefined) throw new Error("It wasn't made smaller.")
  return open(result)
}

const imageOf = (doc: mupdf.PDFDocument): mupdf.PDFObject => {
  const images: mupdf.PDFObject[] = []
  doc
    .findPage(0)
    .get("Resources", "XObject")
    .forEach((object) => images.push(object))
  const [first] = images
  if (first === undefined) throw new Error("The page has no image.")
  return first
}

const factsOf = (object: mupdf.PDFObject) =>
  ["Width", "Height", "Filter", "ColorSpace"].map((key) => String(object.get(key)))

const middle = (doc: mupdf.PDFDocument): number[] => {
  const pixmap = doc.loadImage(imageOf(doc)).toPixmap()
  const [x, y] = [pixmap.getWidth() / 2, pixmap.getHeight() / 2]
  const start = y * pixmap.getStride() + x * pixmap.getNumberOfComponents()
  return Array.from(pixmap.getPixels().subarray(start, start + pixmap.getNumberOfComponents()))
}

const expectClose = (found: number[], expected: number[]) => {
  expect(found).toHaveLength(expected.length)
  found.forEach((value, index) => {
    expect(Math.abs(value - (expected[index] ?? 0))).toBeLessThanOrEqual(6)
  })
}

describe("compress", () => {
  context("when a photo has more detail than its place on the page can show", () => {
    it("takes it down to what the strength asks for", async () => {
      const bytes = await withImage(photo(side, side, 3))
      const jpegOf = (size: string) => [size, size, "/DCTDecode", "/DeviceRGB"]
      expect(factsOf(imageOf(await compressed(bytes)))).toEqual(jpegOf("300"))
      expect(factsOf(imageOf(await compressed(bytes, "strong")))).toEqual(jpegOf("220"))
    })

    it("goes by the largest place, if it is drawn more than once", async () => {
      const bytes = await pdf((doc, page) => {
        const ref = image(doc, photo(side, side, 3), [side, side], {})
        place(page, ref, 36, 36)
        place(doc.addPage(), ref, 144, 144)
      })
      expect(factsOf(imageOf(await compressed(bytes)))[0]).toBe("300")
    })
  })

  context("when a photo is also drawn larger where it can't be seen at first", () => {
    /** The same photo, small on the page, and large in whatever `hide` puts it in. */
    const twice = (hide: (doc: PDFDocument, page: PDFPage, ref: PDFRef) => void) =>
      pdf((doc, page) => {
        const ref = image(doc, photo(side, side, 3), [side, side], {})
        place(page, ref, 36, 36)
        hide(doc, page, ref)
      })

    const width = async (bytes: Uint8Array) => factsOf(imageOf(await compressed(bytes)))[0]

    /** A layer that is switched off, or that shows only on paper, and the photo in it. */
    const onLayer =
      (usage: Content, off: boolean) => (doc: PDFDocument, page: PDFPage, ref: PDFRef) => {
        const { context: objects } = doc
        const layer = objects.register(
          objects.obj({ Type: "OCG", Name: PDFString.of("Large"), Usage: usage }),
        )
        const groups = { OCGs: [layer], D: { OFF: off ? [layer] : [] } }
        doc.catalog.set(name("OCProperties"), objects.obj(groups))
        page.node.normalizedEntries().Resources.set(name("Properties"), objects.obj({ L: layer }))
        const key = page.node.newXObject("Hidden", ref)
        const code = `/OC /L BDC q 144 0 0 144 20 20 cm ${key.toString()} Do Q EMC`
        page.node.addContentStream(objects.register(objects.flateStream(code)))
      }

    /** A drawing of the photo that only an annotation shows. */
    const inAnnotation =
      (flags: number, state: "N" | "D") => (doc: PDFDocument, page: PDFPage, ref: PDFRef) => {
        const { context: objects } = doc
        const look = objects.register(
          objects.flateStream("q 10 0 0 10 0 0 cm /I Do Q", {
            Type: "XObject",
            Subtype: "Form",
            BBox: [0, 0, 10, 10],
            Resources: { XObject: { I: ref } },
          }),
        )
        const note = objects.obj({
          Type: "Annot",
          Subtype: "Stamp",
          Rect: [20, 20, 164, 164],
          F: flags,
          AP: { [state]: look },
        })
        page.node.addAnnot(objects.register(note))
      }

    it("keeps the detail for a layer that is off", async () => {
      expect(await width(await twice(onLayer({}, true)))).toBe("300")
    })

    it("keeps the detail for a layer that only shows on paper", async () => {
      const usage = { View: { ViewState: "OFF" }, Print: { PrintState: "ON" } }
      expect(await width(await twice(onLayer(usage, false)))).toBe("300")
    })

    it("keeps the detail for a hidden or print-only annotation", async () => {
      const [hidden, printOnly] = [2, 4 + 32]
      expect(await width(await twice(inAnnotation(hidden, "N")))).toBe("300")
      expect(await width(await twice(inAnnotation(printOnly, "N")))).toBe("300")
    })

    it("keeps the detail for what an annotation shows while it is pressed", async () => {
      expect(await width(await twice(inAnnotation(0, "D")))).toBe("300")
    })

    it("leaves the file's layers and pages as they were", async () => {
      const doc = await compressed(await twice(onLayer({}, true)))
      expect(doc.countPages()).toBe(1)
      expect(String(doc.findPage(0).get("Resources", "Properties", "L", "Type"))).toBe("/OCG")
    })
  })

  context("when a photo's colors are described by a profile", () => {
    it("keeps the profile, and the numbers that it explains", async () => {
      const flat = new Uint8Array(side * side * 3).map((_, index) => [200, 40, 60][index % 3] ?? 0)
      const calibrated = ["CalRGB", { WhitePoint: [0.95, 1, 1.09], Gamma: [1.8, 1.8, 1.8] }]
      const bytes = await withImage(jpeg(flat, 3), {
        Filter: "DCTDecode",
        ColorSpace: calibrated,
      })
      const noisy = await withImage(photo(side, side, 3), { ColorSpace: calibrated })
      expect(middle(open(bytes))).toHaveLength(3)
      const doc = await compressed(noisy)
      expect(String(imageOf(doc).get("ColorSpace", 0))).toBe("/CalRGB")
      expectClose(middle(doc), middle(open(noisy)))
    })
  })

  context("when a photo is made of the four inks of a printer", () => {
    it("turns it into the three colors of a screen", async () => {
      const bytes = await withImage(jpeg(photo(side, side, 4), 4), {
        Filter: "DCTDecode",
        ColorSpace: "DeviceCMYK",
      })
      expect(factsOf(imageOf(await compressed(bytes)))[3]).toBe("/DeviceRGB")
    })
  })

  context("when an image is a drawing", () => {
    it("keeps its edges sharp, and more of its pixels", async () => {
      const large = 1600
      const bytes = await pdf((doc, page) => {
        const data = drawing(large, large)
        // Not packed at all, as some programs leave it.
        const ref = image(doc, data, [large, large], { Filter: [] })
        place(page, ref, 144, 144)
      })
      const facts = factsOf(imageOf(await compressed(bytes)))
      expect(facts).toEqual(["600", "600", "/FlateDecode", "/DeviceRGB"])
    })
  })

  context("when an image is partly see-through", () => {
    it("keeps what makes it so", async () => {
      const bytes = await pdf((doc, page) => {
        const mask = image(doc, photo(side, side, 1), [side, side], { ColorSpace: "DeviceGray" })
        place(page, image(doc, photo(side, side, 3), [side, side], { SMask: mask }), 144, 144)
      })
      const mask = imageOf(await compressed(bytes)).get("SMask")
      expect(factsOf(mask)).toEqual(["300", "300", "/FlateDecode", "/DeviceGray"])
    })
  })

  context("when a file has text, links and a form next to its photos", () => {
    it("leaves them as they are", async () => {
      const bytes = await pdf((doc, page) => {
        place(page, image(doc, photo(side, side, 3), [side, side], {}), 144, 144)
        page.drawText("Total: 42", { x: 20, y: 350 })
        const field = doc.getForm().createTextField("name")
        field.setText("Ann")
        field.addToPage(page, { x: 20, y: 250, width: 150, height: 20 })
        const link: PDFRef = doc.context.register(
          doc.context.obj({
            Type: "Annot",
            Subtype: "Link",
            Rect: [20, 340, 100, 370],
            A: { S: "URI", URI: "https://example.com" },
          }),
        )
        page.node.addAnnot(link)
      })
      const page = (await compressed(bytes)).loadPage(0)
      expect(page.toStructuredText("").asText()).toContain("Total: 42")
      expect(page.getLinks()).toHaveLength(1)
      expect(page.getWidgets().map((field) => [field.getName(), field.getValue()])).toEqual([
        ["name", "Ann"],
      ])
    })
  })

  context("when a page lists an annotation that was never written", () => {
    it("compresses it, as nothing is lost", async () => {
      const bytes = await pdf((doc, page) => {
        place(page, image(doc, photo(side, side, 3), [side, side], {}), 144, 144)
        page.node.set(name("Annots"), doc.context.obj([PDFRef.of(9999)]))
      })
      expect(factsOf(imageOf(await compressed(bytes)))[0]).toBe("300")
    })
  })

  context("when a field looks the same on several pages", () => {
    it("keeps an annotation of its own on each of them", async () => {
      const bytes = await pdf((doc, page) => {
        place(page, image(doc, photo(side, side, 3), [side, side], {}), 144, 144)
        const { context: objects } = doc
        const pages = [page, doc.addPage(), doc.addPage()]
        const field = objects.nextRef()
        const widgets = pages.map((target) => {
          const widget = objects.register(
            objects.obj({
              Type: "Annot",
              Subtype: "Widget",
              Parent: field,
              Rect: [20, 300, 170, 320],
            }),
          )
          target.node.addAnnot(widget)
          return widget
        })
        objects.assign(field, objects.obj({ FT: "Tx", T: PDFString.of("name"), Kids: widgets }))
        doc.catalog.set(name("AcroForm"), objects.obj({ Fields: [field] }))
      })
      const doc = await compressed(bytes)
      const numbers = [0, 1, 2].map((at) => doc.findPage(at).get("Annots", 0).asIndirect())
      expect(new Set(numbers).size).toBe(3)
    })
  })

  context("when pictures come with long notes from a design program", () => {
    it("packs the notes, but leaves those about the document readable", async () => {
      const notes = `<x:xmpmeta>${"<rdf:li>saved</rdf:li>".repeat(2000)}</x:xmpmeta>`
      const bytes = await pdf((doc, page) => {
        const { context: objects } = doc
        const note = () =>
          objects.register(objects.stream(notes, { Type: "Metadata", Subtype: "XML" }))
        page.node.set(name("Metadata"), note())
        doc.catalog.set(name("Metadata"), note())
      })
      const doc = await compressed(bytes)
      const note = doc.findPage(0).get("Metadata")
      expect(String(note.get("Filter"))).toBe("/FlateDecode")
      expect(note.readStream().asString()).toBe(notes)
      expect(doc.getTrailer().get("Root", "Metadata", "Filter").isNull()).toBe(true)
    })
  })

  context("when a file is as small as it gets", () => {
    it("gives nothing back", async () => {
      const first = await compress(await withImage(photo(side, side, 3)), "strong")
      expect(first).toBeDefined()
      expect(await compress(first ?? new Uint8Array(), "strong")).toBeUndefined()
    })
  })

  it("reports how far it is, up to the end", async () => {
    const shares: number[] = []
    await compress(await withImage(photo(side, side, 3)), "balanced", (share) => shares.push(share))
    expect(shares).toEqual(shares.toSorted((one, other) => one - other))
    expect(shares.at(-1)).toBe(1)
  })
})
