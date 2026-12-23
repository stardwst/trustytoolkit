import { PDFDocument, PDFName, type PDFPage, type PDFRef } from "@cantoo/pdf-lib"

/** The entries of a PDF dictionary, written as an object. */
export type Content = NonNullable<Parameters<PDFDocument["context"]["stream"]>[1]>

/** Colors that flow into each other, as in a photo. A little noise keeps them from packing well. */
export const photo = (width: number, height: number, components: number): Uint8Array => {
  let seed = 1
  return Uint8Array.from({ length: width * height * components }, (_, index) => {
    seed = (seed * 16_807) % 2_147_483_647
    const pixel = Math.floor(index / components)
    const [x, y] = [(pixel % width) / width, Math.floor(pixel / width) / height]
    const wave = Math.sin(x * 5 + (index % components)) * Math.cos(y * 4)
    return Math.round(120 + wave * 80 + (seed % 7))
  })
}

/** Two colors with sharp edges, as in a chart. */
export const drawing = (width: number, height: number): Uint8Array =>
  Uint8Array.from({ length: width * height * 3 }, (_, index) => {
    const pixel = Math.floor(index / 3)
    const isInk = (pixel % width) % 97 < 3 || Math.floor(pixel / width) % 89 < 3
    return isInk ? 20 : 255
  })

/** An image as a PDF holds it. Without a `Filter` its pixels are packed without loss. */
export const image = (
  doc: PDFDocument,
  data: Uint8Array,
  [width, height]: [number, number],
  content: Content,
): PDFRef => {
  const entries = {
    Type: "XObject",
    Subtype: "Image",
    Width: width,
    Height: height,
    BitsPerComponent: 8,
    ColorSpace: "DeviceRGB",
    ...content,
  }
  const { context } = doc
  const isPacked = "Filter" in content
  return context.register(
    isPacked ? context.stream(data, entries) : context.flateStream(data, entries),
  )
}

/** Draws an image over a place on a page, in points. */
export const place = (page: PDFPage, ref: PDFRef, width: number, height: number): void => {
  const name = page.node.newXObject("Image", ref)
  const { context } = page.doc
  const code = `q ${width} 0 0 ${height} 20 20 cm ${name.toString()} Do Q`
  page.node.addContentStream(context.register(context.flateStream(code)))
}

export const pdf = async (
  build: (doc: PDFDocument, page: PDFPage) => void | Promise<void> = () => {},
): Promise<Uint8Array> => {
  const doc = await PDFDocument.create()
  await build(doc, doc.addPage([400, 400]))
  return doc.save()
}

/** A file as text, one letter for each byte, to break it in a chosen place. */
export const textOf = (bytes: Uint8Array): string => new TextDecoder("latin1").decode(bytes)

export const bytesOf = (text: string): Uint8Array =>
  Uint8Array.from(text, (letter) => letter.charCodeAt(0))

export const name = PDFName.of
