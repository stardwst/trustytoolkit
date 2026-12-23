import { readFile } from "node:fs/promises"

import {
  decodePDFRawStream,
  PDFDocument,
  PDFName,
  PDFObjectStream,
  PDFRawStream,
  PDFString,
  type PDFPage,
} from "@cantoo/pdf-lib"

/** Small documents for specs. */
export const pdf = async (
  pages: number,
  build: (doc: PDFDocument, pages: PDFPage[]) => void | Promise<void> = () => {},
): Promise<PDFDocument> => {
  const doc = await PDFDocument.create()
  // Each page has a width and a text of its own, which tell it apart.
  const sheets = Array.from({ length: pages }, (_, index) => {
    const page = doc.addPage([101 + index, 200])
    page.drawText(`Page ${index + 1}`, { size: 10 })
    return page
  })
  await build(doc, sheets)
  return doc
}

/** A PDF of `fixtures/`, which pdf-lib didn't write. */
export const sample = async (file: string): Promise<Uint8Array> =>
  new Uint8Array(await readFile(new URL(`./fixtures/${file}`, import.meta.url)))

export const save = (doc: PDFDocument): Promise<Uint8Array> =>
  doc.save({ updateFieldAppearances: false })

export const bytesOf = async (blob: Blob): Promise<Uint8Array> =>
  new Uint8Array(await blob.arrayBuffer())

export const load = async (blob: Blob): Promise<PDFDocument> =>
  PDFDocument.load(await bytesOf(blob), { updateMetadata: false, preserveXFA: true })

export const widthsOf = (doc: PDFDocument): number[] =>
  doc.getPages().map((page) => page.getWidth())

/** Everything in a file: its objects as text, and what they draw. */
export const contentOf = (doc: PDFDocument): string =>
  doc.context
    .enumerateIndirectObjects()
    .filter(([, object]) => !(object instanceof PDFObjectStream))
    .map(([, object]) => {
      if (!(object instanceof PDFRawStream)) return String(object)
      const type = object.dict.lookup(PDFName.of("Type"))
      if (type === PDFName.of("ObjStm") || type === PDFName.of("XRef")) return ""
      return `${object.dict}\n${new TextDecoder("latin1").decode(decodePDFRawStream(object).decode())}`
    })
    .join("\n")

/** Text as pdf-lib writes it on a page. */
export const hex = (text: string): string =>
  [...text].map((letter) => letter.charCodeAt(0).toString(16).toUpperCase()).join("")

export const addLink = (from: PDFPage, target: object): void => {
  const { context } = from.doc
  const link = { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], ...target }
  from.node.addAnnot(context.register(context.obj(link as never)))
}

export const addField = (doc: PDFDocument, page: PDFPage, name: string, value: string): void => {
  const field = doc.getForm().createTextField(name)
  field.setText(value)
  field.addToPage(page, { x: 10, y: 50, width: 80, height: 20 })
}

/** Signs a page, as far as a PDF without the certificate can tell. */
export const sign = (doc: PDFDocument, page: PDFPage, value?: string): void => {
  const { context, catalog } = doc
  const look = context.register(
    context.stream("0 0 9 9 re f", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 9, 9] }),
  )
  const field = context.register(
    context.obj({
      Type: "Annot",
      Subtype: "Widget",
      FT: "Sig",
      T: PDFString.of("signature"),
      Rect: [0, 0, 50, 20],
      P: page.ref,
      AP: { N: look },
      ...(value === undefined ? {} : { V: { Type: "Sig", Name: PDFString.of(value) } }),
    }),
  )
  page.node.addAnnot(field)
  catalog.set(PDFName.of("AcroForm"), context.obj({ Fields: [field], SigFlags: 3 }))
}
