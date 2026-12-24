import { utimes, writeFile } from "node:fs/promises"

import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib"
import type { Page, TestInfo } from "@playwright/test"

/** Files with the same content and a date, to add as a person would from their disk. */
export const datedCopies = (
  info: TestInfo,
  content: Buffer,
  date: Date,
  names: string[],
): Promise<string[]> =>
  Promise.all(
    names.map(async (name) => {
      const path = info.outputPath(name)
      await writeFile(path, content)
      await utimes(path, date, date)
      return path
    }),
  )

/** The date of each file in a ZIP, as unpacking would restore it. */
export const datesIn = (zip: Buffer): Date[] => {
  const dates: Date[] = []
  // Each entry of the directory at the end starts with this.
  const mark = Buffer.from([0x50, 0x4b, 0x01, 0x02])
  for (let at = zip.indexOf(mark); at !== -1; at = zip.indexOf(mark, at + 4)) {
    const time = zip.readUInt16LE(at + 12)
    const day = zip.readUInt16LE(at + 14)
    dates.push(
      new Date(
        1980 + (day >> 9),
        ((day >> 5) & 15) - 1,
        day & 31,
        time >> 11,
        (time >> 5) & 63,
        (time & 31) * 2,
      ),
    )
  }
  return dates
}

/** What goes before a worker's code: a canvas that answers as one does that resists fingerprinting. */
const noise = `
  const noise = (width, height) => {
    const picture = new ImageData(width, height)
    picture.data.forEach((_, at) => (picture.data[at] = Math.random() * 256))
    return picture
  }
  OffscreenCanvasRenderingContext2D.prototype.getImageData = (x, y, width, height) =>
    noise(width, height)
  const encode = OffscreenCanvas.prototype.convertToBlob
  OffscreenCanvas.prototype.convertToBlob = function (options) {
    this.getContext("2d").putImageData(noise(this.width, this.height), 0, 0)
    return encode.call(this, options)
  };
`

/** Takes parts away from the browser, as an old one or Lockdown Mode does, on the page and off it. */
export const takeAway = async (page: Page, ...parts: string[]): Promise<void> => {
  const code = parts.map((name) => `delete globalThis.${name};`).join("")
  await page.addInitScript(code)
  await page.context().route(/\/_astro\/worker[^/]*\.js$/, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: code + (await response.text()) })
  })
}

export const hideCanvas = async (page: Page): Promise<void> => {
  await page.context().route(/\/_astro\/worker[^/]*\.js$/, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: noise + (await response.text()) })
  })
}

/** Keeps WebAssembly from running, as a browser does that is set up to be strict. */
export const refuseWebAssembly = async (page: Page): Promise<void> => {
  await page.context().route(/^http.*\/(_astro\/worker[^/]*\.js|[\w-]+)$/, async (route) => {
    const response = await route.fetch()
    const policy = "script-src 'self' 'unsafe-inline'"
    const headers = { ...response.headers(), "content-security-policy": policy }
    await route.fulfill({ response, headers })
  })
}

/** Gives canvases a limit, as phones have one. What is drawn on a larger one is lost. */
export const limitCanvas = async (page: Page, pixels: number): Promise<void> => {
  const code = `
    const brush = OffscreenCanvasRenderingContext2D.prototype
    const draw = brush.drawImage
    brush.drawImage = function (...rest) {
      if (this.canvas.width * this.canvas.height <= ${pixels}) draw.apply(this, rest)
    };
    const read = brush.getImageData
    brush.getImageData = function (x, y, width, height) {
      const isLost = this.canvas.width * this.canvas.height > ${pixels}
      return isLost ? new ImageData(width, height) : read.call(this, x, y, width, height)
    };
  `
  await page.context().route(/\/_astro\/worker[^/]*\.js$/, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: code + (await response.text()) })
  })
}

/** A PDF with small black letters, which a browser smooths in another way than large ones. */
export const smallPrint = async () => {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.TimesRoman)
  const sheet = doc.addPage([300, 200])
  for (let line = 0; line < 12; line += 1) {
    const text = "The quick brown fox jumps over the lazy dog"
    sheet.drawText(text, { x: 10, y: 180 - 14 * line, size: 11, font })
  }
  return {
    name: "text.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  }
}

/**
 * How many pixels of a picture have a color, and how many are dark. Browsers can smooth letters for the
 * colored dots of a screen, which depends on the computer.
 */
export const countColored = (page: Page, picture: Buffer, type: string) =>
  page.evaluate(
    async ([data, kind]) => {
      const response = await fetch(`data:${kind};base64,${data}`)
      const image = await createImageBitmap(await response.blob())
      const drawing = new OffscreenCanvas(image.width, image.height).getContext("2d")
      if (drawing === null) throw new Error("There is no canvas.")
      drawing.drawImage(image, 0, 0)
      const { data: colors } = drawing.getImageData(0, 0, image.width, image.height)
      let [colored, dark] = [0, 0]
      for (let at = 0; at < colors.length; at += 4) {
        const [red = 0, green = 0, blue = 0] = colors.subarray(at, at + 3)
        // A little, as JPG rounds.
        if (Math.max(red, green, blue) - Math.min(red, green, blue) > 6) colored += 1
        if (green < 64) dark += 1
      }
      return { colored, dark }
    },
    [picture.toString("base64"), type] as const,
  )
