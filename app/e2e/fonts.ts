import { PDFDocument, PDFName } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import type { Upload } from "./images.ts"

const font = (name: string) => ({
  Type: "Font",
  Subtype: "TrueType",
  BaseFont: name,
  Encoding: "WinAnsiEncoding",
})

/** A page in Helvetica and in bold Arial. It names the fonts, and leaves them to the reader. */
export const withCommonFonts = async (): Promise<Upload> => {
  const doc = await PDFDocument.create()
  const { node } = doc.addPage([300, 200])
  const fonts = { One: font("Helvetica"), Two: font("Arial,Bold") }
  node.set(PDFName.of("Resources"), doc.context.obj({ Font: fonts }))
  const text =
    "BT /One 40 Tf 20 140 Td (Helvetica) Tj ET BT /Two 40 Tf 20 60 Td (Arial, bold) Tj ET"
  node.set(PDFName.of("Contents"), doc.context.register(doc.context.stream(text)))
  const buffer = Buffer.from(await doc.save())
  return { name: "fonts.pdf", mimeType: "application/pdf", buffer }
}

/** The names of the site's own fonts for PDFs that the page has loaded from here on. */
export const fontsAskedFor = (page: Page): (() => string[]) => {
  const names = new Set<string>()
  page.on("response", (response) => {
    const name = /\/(LiberationSans-[A-Za-z]+)[^/]*\.ttf$/.exec(response.url())?.[1]
    if (name !== undefined && response.ok()) names.add(name)
  })
  return () => [...names].toSorted()
}
