import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { createWriter, type Sheet } from "./document.ts"
import type { Picture } from "./picture.ts"

const photo: Picture = {
  width: 400,
  height: 300,
  orientation: 1,
  bits: 8,
  color: { space: "rgb" },
  inverted: false,
  encoding: "jpeg",
  data: new Blob([new Uint8Array([0xff, 0xd8, 1, 2, 3])]),
}

const sheet = (width: number, changed: Partial<Picture> = {}): Sheet => ({
  picture: { ...photo, ...changed },
  page: { width, height: 200 },
  matrix: [width, 0, 0, 200, 0, 0],
})

const written = async (...sheets: Sheet[]): Promise<PDFDocument> => {
  const writer = createWriter()
  sheets.forEach(writer.add)
  // The strict parser reads by the offsets in the file, so a wrong one fails here.
  return PDFDocument.load(await writer.finish().arrayBuffer(), { throwOnInvalidObject: true })
}

const imageOn = (doc: PDFDocument, index = 0): PDFRawStream =>
  doc
    .getPage(index)
    .node.Resources()
    ?.lookup(PDFName.of("XObject"), PDFDict)
    .lookup(PDFName.of("Image")) as PDFRawStream

describe("the PDF writer", () => {
  it("gives each image a page, in order", async () => {
    const doc = await written(sheet(101), sheet(102), sheet(103))
    expect(doc.getPages().map((page) => page.getWidth())).toEqual([101, 102, 103])
  })

  it("puts the image's data in as it is", async () => {
    const image = imageOn(await written(sheet(100)))
    expect([...image.contents]).toEqual([0xff, 0xd8, 1, 2, 3])
    expect(image.dict.toString()).toContain("/DCTDecode")
  })

  it("says where every object is", async () => {
    const writer = createWriter()
    writer.add(
      sheet(100, {
        color: { space: "gray", profile: { data: new Uint8Array(3), deflated: true } },
      }),
    )
    writer.add(sheet(100))
    const text = new TextDecoder("latin1").decode(await writer.finish().arrayBuffer())
    const table = Number(/startxref\n(\d+)/.exec(text)?.[1])
    const offsets = [...text.slice(table).matchAll(/(\d{10}) 00000 n/g)].map(([, at]) => Number(at))
    expect(text.slice(table)).toMatch(/^xref\n/)
    expect(offsets.length).toBeGreaterThan(8)
    offsets.forEach((offset, index) => {
      expect(text.slice(offset).startsWith(`${index + 1} 0 obj\n`)).toBe(true)
    })
  })

  context("when an image has its own colors", () => {
    it("passes them on", async () => {
      const profile = { data: new Uint8Array([9, 9]), deflated: false }
      const doc = await written(
        sheet(100, { color: { space: "rgb", profile } }),
        sheet(100, { color: { space: "cmyk" }, inverted: true }),
        sheet(100, {
          color: { space: "palette", palette: new Uint8Array([255, 0, 0, 0, 0, 255]) },
          encoding: "rows",
          bits: 1,
        }),
      )
      expect(imageOn(doc, 0).dict.toString()).toContain("/ICCBased")
      expect(imageOn(doc, 1).dict.toString()).toContain("/Decode [ 1 0 1 0 1 0 1 0 ]")
      expect(imageOn(doc, 2).dict.toString()).toContain("/Indexed /DeviceRGB 1 <ff00000000ff>")
      expect(imageOn(doc, 2).dict.toString()).toMatch(/\/Colors 1\s+\/BitsPerComponent 1/)
    })
  })
})
