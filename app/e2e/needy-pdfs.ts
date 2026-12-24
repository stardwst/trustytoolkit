import { PDFDocument } from "@cantoo/pdf-lib"

import type { Upload } from "./images.ts"

/** A PDF of one page, written out by hand. `objects` are numbered from 5. */
const written = (name: string, resources: string, content: string, objects: string[] = []) => {
  const page = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << ${resources} >> /Contents 4 0 R >>`
  const all = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    page,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ...objects,
  ]
  let body = "%PDF-1.7\n"
  const offsets = all.map((object, index) => {
    const offset = body.length
    body += `${index + 1} 0 obj\n${object}\nendobj\n`
    return `${String(offset).padStart(10, "0")} 00000 n \n`
  })
  const table = `xref\n0 ${all.length + 1}\n0000000000 65535 f \n${offsets.join("")}`
  const end = `trailer\n<< /Size ${all.length + 1} /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`
  const buffer = Buffer.from(body + table + end, "latin1")
  return { name: `${name}.pdf`, mimeType: "application/pdf", buffer } satisfies Upload
}

const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} >>`

/** Text in fonts that the PDF doesn't bring, one below the other. */
const withFonts = (name: string, ...fonts: string[]) =>
  written(
    name,
    `/Font << ${fonts.map((each, index) => `/F${index} ${font(each)}`).join(" ")} >>`,
    fonts
      .map((_, index) => `BT /F${index} 40 Tf 20 ${150 - index * 45} Td (abcd) Tj ET`)
      .join("\n"),
  )

/** East Asian text, whose encoding and whose letters pdf.js looks up in character maps. */
const withMap = (name: string, encoding: string, ordering: string, text: string) =>
  written(name, "/Font << /F 5 0 R >>", `BT /F 60 Tf 20 80 Td <${text}> Tj ET`, [
    `<< /Type /Font /Subtype /Type0 /BaseFont /Some /Encoding /${encoding} /DescendantFonts [6 0 R] >>`,
    `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /Some /CIDSystemInfo << /Registry (Adobe) /Ordering (${ordering}) /Supplement 2 >> /FontDescriptor 7 0 R >>`,
    "<< /Type /FontDescriptor /FontName /Some /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>",
  ])

const picture = "q 200 0 0 150 50 25 cm /I Do Q"

const image = (entries: string, data: Buffer) =>
  `<< /Type /XObject /Subtype /Image ${entries} /Length ${data.length} >>\nstream\n${data.toString("latin1")}\nendstream`

const withPicture = (name: string, entries: string, data: Buffer) =>
  written(name, "/XObject << /I 5 0 R >>", picture, [image(entries, data)])

/** A red square of 16 pixels, and a black one of 64. */
const jpeg2000 = Buffer.from(
  "AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAEAAAABAAAwcHAAAAAAAPY29scgEAAAAAABAAAACtanAyY/9P/1EALwAAAAAAEAAAABAAAAAAAAAAAAAAABAAAAAQAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAQEBAAB/1wAEEBASEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAAKQAB/5PPtAgET8+0CAifz7QICJ+AgICAgICAgICAgID/2Q==",
  "base64",
)
const jbig2 = Buffer.from(
  "AAAAADAAAQAAABMAAABAAAAAQAAAAAAAAAAAAAAAAAAAASYAAQAAACkAAABAAAAAQAAAAAAAAAAAAAEmoHhv////////////////////+ACACA==",
  "base64",
)

const square = Buffer.alloc(16 * 16 * 4, 90)

/** It needs nothing but pdf.js. */
export const plain = written("plain", "", "0.2 0.4 0.8 rg 50 50 200 100 re f")

/** Each needs another part of what pdf.js looks up elsewhere. */
export const needy: Upload[] = [
  withFonts("arial", "Helvetica"),
  withFonts("arial-styles", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"),
  withFonts("times", "Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"),
  withFonts("courier", "Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"),
  withFonts("symbols", "Symbol", "ZapfDingbats"),
  withMap("japanese", "90ms-RKSJ-H", "Japan1", "93FA967B"),
  withMap("simplified-chinese", "UniGB-UCS2-H", "GB1", "4E2D6587"),
  withMap("traditional-chinese", "UniCNS-UCS2-H", "CNS1", "4E2D6587"),
  withMap("korean", "KSCms-UHC-H", "Korea1", "C7D1B1B9"),
  withPicture("jpeg-2000", "/Width 16 /Height 16 /Filter /JPXDecode", jpeg2000),
  withPicture(
    "jbig2",
    "/Width 64 /Height 64 /BitsPerComponent 1 /ColorSpace /DeviceGray /Filter /JBIG2Decode",
    jbig2,
  ),
  written(
    "several",
    `/Font << /F0 ${font("Helvetica")} /F1 ${font("Symbol")} >> /XObject << /I 5 0 R >>`,
    `${picture} BT /F0 40 Tf 20 150 Td (abcd) Tj /F1 40 Tf (abcd) Tj ET`,
    [image("/Width 16 /Height 16 /Filter /JPXDecode", jpeg2000)],
  ),
]

/** They need something that is part of PDF to JPG itself, and that the other tools do without. */
export const colorful: Upload[] = [
  withPicture(
    "print-colors",
    "/Width 16 /Height 16 /BitsPerComponent 8 /ColorSpace /DeviceCMYK",
    square,
  ),
]

/** One page that needs all of it. */
export const everything = async (): Promise<Upload> => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([900, 1000])
  const all = [...needy, ...colorful]
  const parts = await Promise.all(all.map(async ({ buffer }) => (await doc.embedPdf(buffer))[0]!))
  parts.forEach((part, index) =>
    page.drawPage(part, { x: (index % 3) * 300, y: 800 - Math.floor(index / 3) * 200 }),
  )
  const buffer = Buffer.from(await doc.save())
  return { name: "everything.pdf", mimeType: "application/pdf", buffer }
}

/** The same page two times, as some tools have to leave one. */
export const twice = async (file: Upload): Promise<Upload> => {
  const doc = await PDFDocument.load(file.buffer)
  const [copy] = await doc.copyPages(doc, [0])
  doc.addPage(copy)
  return { ...file, buffer: Buffer.from(await doc.save()) }
}

/** A page that needs something, and one that doesn't. */
export const mixed = async (file: Upload): Promise<Upload> => {
  const doc = await PDFDocument.load(file.buffer)
  const [page] = await doc.copyPages(await PDFDocument.load(plain.buffer), [0])
  doc.addPage(page)
  return { ...file, name: `mixed-${file.name}`, buffer: Buffer.from(await doc.save()) }
}

/** The second of its pages isn't there, so it can't be drawn. */
export const torn = async (): Promise<Upload> => {
  const doc = await PDFDocument.load((await twice(plain)).buffer)
  doc.context.delete(doc.getPage(1).ref)
  return { ...plain, name: "torn.pdf", buffer: Buffer.from(await doc.save()) }
}
