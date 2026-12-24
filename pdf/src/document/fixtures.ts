import { readFile } from "node:fs/promises"
import { inflateSync } from "node:zlib"

import {
  decodePDFRawStream,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFObjectStream,
  PDFRawStream,
  PDFString,
  type PDFPage,
  type PDFRef,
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

/**
 * A form for two people, with a field of the same name in the same place on each page, as Adobe's
 * designer makes them. Only the first has signed.
 */
export const forTwo = (): Promise<PDFDocument> =>
  pdf(2, (doc, pages) => {
    const { context, catalog } = doc
    const form = context.nextRef()
    const groups = pages.map((page, index) => {
      sign(doc, page, index === 0 ? "Ann" : undefined)
      const annotations = page.node.Annots()
      const Kids = [annotations?.get(0) as PDFRef]
      const T = PDFString.of(`Page${index + 1}`)
      const group = context.register(context.obj({ T, Parent: form, Kids }))
      annotations?.lookup(0, PDFDict).set(PDFName.of("Parent"), group)
      return group
    })
    context.assign(form, context.obj({ T: PDFString.of("form1"), Kids: groups }))
    catalog.set(PDFName.of("AcroForm"), context.obj({ Fields: [form], SigFlags: 3 }))
  })

/** What a file's table of objects says, read without pdf-lib. */
export type Table = {
  /** The size that the file claims. */
  size: number
  /** The numbers that the table has a line for, free or not. */
  lines: number[]
  /** The numbers of the objects that it says where to find. */
  used: Set<number>
  /** Those of them that are not where it says. */
  misplaced: number[]
  /** The numbers that something in the file leads to, the document's root among them. */
  wanted: Set<number>
  root: number
}

const numbersIn = (text: string, pattern: RegExp): number[] =>
  [...text.matchAll(pattern)].map(([, number]) => Number(number))

const streamIn = (part: string): Buffer =>
  Buffer.from(/stream\n([^]*?)\nendstream/.exec(part)?.[1] ?? "", "latin1")

/** Reads a table of either kind: the plain one of old versions, or the compressed one. */
export const tableOf = async (blob: Blob): Promise<Table> => {
  const text = Buffer.from(await bytesOf(blob)).toString("latin1")
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)?.[1])
  const table = text.slice(start)
  const startsAt = (place: number, number: number) => text.startsWith(`${number} 0 obj\n`, place)
  const lines: number[] = []
  const used = new Set<number>()
  const misplaced: number[] = []
  const groups = new Map<number, number>()

  if (table.startsWith("xref\n")) {
    const [, first, count] = /^xref\n(\d+) (\d+)\n/.exec(table) ?? []
    const from = table.indexOf("\n", 5) + 1
    for (let index = 0; index < Number(count); index += 1) {
      const line = table.slice(from + 20 * index, from + 20 * (index + 1))
      const [, place, use] = /^(\d{10}) \d{5} ([nf]) \n$/.exec(line) ?? []
      const number = Number(first) + index
      if (use === undefined) throw new Error(`Line ${number} of the table is wrong.`)
      lines.push(number)
      if (use !== "n") continue
      used.add(number)
      if (!startsAt(Number(place), number)) misplaced.push(number)
    }
    // One table, with nothing but the trailer after it.
    if (!table.slice(from + 20 * lines.length).startsWith("trailer\n")) throw new Error("Parts.")
  } else {
    const runs = numbersIn(/\/Index \[([^\]]*)\]/.exec(table)?.[1] ?? "", /(\d+)/g)
    for (let run = 0; run < runs.length; run += 2) {
      const [first = 0, count = 0] = runs.slice(run, run + 2)
      for (let index = 0; index < count; index += 1) lines.push(first + index)
    }
    const entries = inflateSync(streamIn(table))
    lines.forEach((number, index) => {
      const type = entries[8 * index]
      const place = entries.readUIntBE(8 * index + 1, 5)
      if (type === 0) return
      used.add(number)
      if (type === 2) groups.set(number, place)
      else if (!startsAt(place, number)) misplaced.push(number)
    })
  }

  // Objects in a group have to be in the one that the table says, and lead to others too.
  const inGroups = [...new Set(groups.values())].map((group) => {
    const object = new RegExp(`(?<!\\d)${group} 0 obj\n[^]*?endobj`).exec(text)?.[0] ?? ""
    const content = inflateSync(streamIn(object)).toString("latin1")
    const first = Number(/\/First (\d+)/.exec(object)?.[1])
    const numbers = numbersIn(content.slice(0, first), /(\d+) \d+/g)
    groups.forEach((of, number) => {
      if (of === group && !numbers.includes(number)) misplaced.push(number)
    })
    return content.slice(first)
  })

  const plain = text.replace(/stream\n[^]*?\nendstream/g, "")
  const wanted = new Set(numbersIn([plain, ...inGroups].join("\n"), /(\d+) 0 R\b/g))
  const size = Number(/\/Size (\d+)/.exec(table)?.[1])
  const root = Number(/\/Root (\d+) 0 R/.exec(table)?.[1])
  return { size, lines, used, misplaced, wanted, root }
}
