import { readFile } from "node:fs/promises"

import {
  drawObject,
  PDFDocument,
  PDFName,
  popGraphicsState,
  pushGraphicsState,
  scale,
  StandardFonts,
  translate,
} from "@cantoo/pdf-lib"
import type { Download, Page } from "@playwright/test"

import { hideCanvas } from "./pictures.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

type Upload = { name: string; mimeType: string; buffer: Buffer }
type Protection = Parameters<PDFDocument["encrypt"]>[0]

const a4: [number, number] = [595, 842]

const pdf = async (
  name: string,
  pages: [number, number][],
  protection?: Protection,
): Promise<Upload> => {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  pages.forEach((size, index) =>
    doc.addPage(size).drawText(`Page ${index + 1}`, { x: 50, y: size[1] / 2, size: 60, font }),
  )
  if (protection) await doc.encrypt(protection)
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) }
}

/** A PDF with a font of its own. Whichever it is, the PDF calls it the same. */
const lettered = async (name: string, font: string): Promise<Upload> => {
  const doc = await PDFDocument.create()
  const { context: objects } = doc
  const path = `../../utils/fonts/liberation-sans/LiberationSans-${font}.ttf`
  const program = objects.flateStream(await readFile(new URL(path, import.meta.url)))
  const entry = objects.obj({
    Type: "Font",
    Subtype: "TrueType",
    BaseFont: "AAAAAA+Letters",
    Encoding: "WinAnsiEncoding",
    FirstChar: 32,
    LastChar: 126,
    Widths: Array.from({ length: 95 }, () => 700),
    FontDescriptor: objects.register(
      objects.obj({
        Type: "FontDescriptor",
        FontName: "AAAAAA+Letters",
        Flags: 32,
        FontBBox: [-500, -300, 1200, 1000],
        ItalicAngle: 0,
        Ascent: 905,
        Descent: -212,
        CapHeight: 729,
        StemV: 80,
        FontFile2: objects.register(program),
      }),
    ),
  })
  const sheet = doc.addPage([400, 200])
  sheet.node.setFontDictionary(PDFName.of("F1"), objects.register(entry))
  sheet.node.addContentStream(
    objects.register(objects.stream("BT /F1 60 Tf 30 80 Td (Rgaf&) Tj ET")),
  )
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) }
}

/** A PDF written out by hand, for what pdf-lib can't make. The first object is its catalog. */
const written = (name: string, objects: string[], trailer = ""): Upload => {
  let body = "%PDF-1.7\n"
  const offsets = objects.map((content, index) => {
    const offset = body.length
    body += `${index + 1} 0 obj\n${content}\nendobj\n`
    return `${String(offset).padStart(10, "0")} 00000 n \n`
  })
  const size = objects.length + 1
  const table = `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join("")}`
  const end = `trailer\n<< /Size ${size} /Root 1 0 R ${trailer}>>\nstartxref\n${body.length}\n%%EOF\n`
  return { name, mimeType: "application/pdf", buffer: Buffer.from(body + table + end, "latin1") }
}

const page1 = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>"
const catalog = "<< /Type /Catalog /Pages 2 0 R >>"

/**
 * Two colors that only a wide screen has all of, side by side, in Display P3 as a phone takes photos.
 * Stored, as not every browser can write such a file.
 */
const vivid = {
  jpeg: await readFile(new URL("../../tools/pdf-to-jpg/fixtures/display-p3.jpg", import.meta.url)),
  size: { width: 64, height: 32 },
  left: [94, 204, 78],
  right: [229, 77, 64],
}

/**
 * A PDF with a Display P3 image twice: as a photo, and as bare pixels with the photo's color profile.
 * `colors` is what the browser itself shows for the photo.
 */
const wide = async (page: Page) => {
  const { jpeg, size, left, right } = vivid
  const colors = await page.evaluate(async (data) => {
    const response = await fetch(`data:image/jpeg;base64,${data}`)
    const shown = new OffscreenCanvas(64, 32).getContext("2d")
    if (shown === null) throw new Error("There is no canvas.")
    shown.drawImage(await createImageBitmap(await response.blob()), 0, 0)
    return [16, 48].map((x) => Array.from(shown.getImageData(x, 16, 1, 1).data.subarray(0, 3)))
  }, jpeg.toString("base64"))
  const row = Array.from({ length: size.width }, (_, x) => (x < size.width / 2 ? left : right))
  const pixels = Array.from({ length: size.height }, () => row.flat()).flat()

  // The profile is in one piece, after the part's marker, its length, its name and two numbers.
  const at = jpeg.indexOf("ICC_PROFILE\0")
  const profile = jpeg.subarray(at + 14, at - 2 + jpeg.readUInt16BE(at - 2))

  const doc = await PDFDocument.create()
  const space = doc.context.obj([
    "ICCBased",
    doc.context.register(doc.context.stream(profile, { N: 3 })),
  ])
  const entries = {
    Type: "XObject",
    Subtype: "Image",
    Width: 64,
    Height: 32,
    BitsPerComponent: 8,
    ColorSpace: space,
  }
  const images = [
    doc.context.stream(jpeg, { ...entries, Filter: "DCTDecode" }),
    doc.context.flateStream(new Uint8Array(pixels), entries),
  ]
  const sheet = doc.addPage([64, 64])
  images.forEach((image, index) => {
    const key = sheet.node.newXObject("Image", doc.context.register(image))
    sheet.pushOperators(
      pushGraphicsState(),
      translate(0, 32 - index * 32),
      scale(64, 32),
      drawObject(key),
      popGraphicsState(),
    )
  })
  const buffer = Buffer.from(await doc.save())
  return { file: { name: "p3.pdf", mimeType: "application/pdf", buffer }, colors }
}

/** The colors in the middle of the four quarters of a downloaded JPG. */
const quarters = async (page: Page, file: Download) => {
  const bytes = await readFile(await file.path())
  return page.evaluate(async (data) => {
    const response = await fetch(`data:image/jpeg;base64,${data}`)
    const image = await createImageBitmap(await response.blob())
    const drawing = new OffscreenCanvas(image.width, image.height).getContext("2d")
    if (drawing === null) throw new Error("There is no canvas.")
    drawing.drawImage(image, 0, 0)
    return [1, 3].flatMap((row) =>
      [1, 3].map((column) => {
        const x = (image.width * column) / 4
        return Array.from(drawing.getImageData(x, (image.height * row) / 4, 1, 1).data)
      }),
    )
  }, bytes.toString("base64"))
}

/** Colors may differ a little, as each side rounds in its own way, and a JPG is not exact. */
const expectColors = (found: number[][], expected: number[][]) => {
  found.forEach((color, index) => {
    const wanted = expected[index % expected.length] ?? []
    wanted.forEach((value, channel) => {
      expect(Math.abs((color[channel] ?? 0) - value), `${index}: ${color}`).toBeLessThan(6)
    })
  })
}

const add = (page: Page, file: Upload) => page.locator('input[type="file"]').setInputFiles(file)

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

const download = async (page: Page, link: string): Promise<Download> => {
  const started = page.waitForEvent("download")
  await page.getByRole("link", { name: link, exact: true }).click()
  return started
}

/** What a downloaded JPG looks like once a browser opens it. */
const look = async (page: Page, file: Download) => {
  const bytes = await readFile(await file.path())
  return page.evaluate(async (data) => {
    const response = await fetch(`data:image/jpeg;base64,${data}`)
    const image = await createImageBitmap(await response.blob())
    const drawing = new OffscreenCanvas(image.width, image.height).getContext("2d")
    if (drawing === null) throw new Error("There is no canvas.")
    drawing.drawImage(image, 0, 0)
    const pixels = drawing.getImageData(0, 0, image.width, image.height).data
    const dark = pixels.filter((value, index) => index % 4 === 0 && value < 64).length
    const [corner] = pixels
    return { width: image.width, height: image.height, corner, hasText: dark > 500 }
  }, bytes.toString("base64"))
}

/** The names in a zip, from the list at its end. */
const namesIn = (zip: Buffer): string[] => {
  const names: string[] = []
  let at = zip.indexOf("PK\x01\x02")
  while (at !== -1) {
    names.push(zip.toString("utf8", at + 46, at + 46 + zip.readUInt16LE(at + 28)))
    at = zip.indexOf("PK\x01\x02", at + 46)
  }
  return names
}

describe("PDF to JPG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/pdf-to-jpg")
  })

  context("when a PDF has several pages", () => {
    it("offers all of them in a zip, and each by itself", async ({ page, expectAccessible }) => {
      await add(page, await pdf("offer.pdf", [a4, [842, 595]]))
      await expect(page.getByText("2 pages")).toBeVisible()
      await expectAccessible()
      await button(page, "Convert to JPG").click()
      await expect(page.getByText("Your 2 images are ready.")).toBeVisible()
      await expectAccessible()

      const zip = await download(page, "Download all (ZIP)")
      expect(zip.suggestedFilename()).toBe("offer.zip")
      expect(namesIn(await readFile(await zip.path()))).toEqual(["offer-1.jpg", "offer-2.jpg"])

      const second = await download(page, "Download page 2")
      expect(second.suggestedFilename()).toBe("offer-2.jpg")
      // White paper, and text in a font that the file leaves to the reader.
      expect(await look(page, second)).toEqual({
        width: 1754,
        height: 1240,
        corner: 255,
        hasText: true,
      })
    })
  })

  context("when a PDF has one page", () => {
    it("gives one image, and sends nothing anywhere", async ({ page }) => {
      const sent: string[] = []
      page.on("request", (request) => {
        const { origin } = new URL(page.url())
        const own = request.url().startsWith(origin) || request.url().startsWith("blob:")
        if (request.method() !== "GET" || !own) sent.push(request.url())
      })
      await add(page, await pdf("scan.pdf", [a4]))
      await button(page, "Convert to JPG").click()
      const file = await download(page, "Download")
      expect(file.suggestedFilename()).toBe("scan.jpg")
      expect(sent).toEqual([])
      expect(await look(page, file)).toMatchObject({ width: 1240, height: 1754 })
    })
  })

  context("when a PDF has been converted, and somebody leaves the page", () => {
    // Taking a font out of a worker can crash the tab in WebKit once the worker ends.
    it("still has the fonts of the PDF, so that the tab survives", async ({ page }) => {
      await add(page, await pdf("scan.pdf", [a4]))
      await button(page, "Convert to JPG").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()
      const sizes = await Promise.all(
        page
          .workers()
          .map((worker) => worker.evaluate(() => Reflect.get(globalThis, "fonts")?.size)),
      )
      expect(Math.max(...sizes)).toBeGreaterThan(0)
      await page.reload()
      await expect(page.getByText("scan.pdf")).toHaveCount(0)
    })
  })

  context("when two PDFs call different fonts the same", () => {
    it("draws each with its own, although the first one's stays", async ({ page }) => {
      const files = [await lettered("a.pdf", "Regular"), await lettered("b.pdf", "BoldItalic")]
      const convert = async (file?: Upload) => {
        if (file) await add(page, file)
        await button(page, "Convert to JPG").click()
        const [saved] = await Promise.all([
          page.waitForEvent("download"),
          page.getByRole("link", { name: "Download" }).click(),
        ])
        return readFile(await saved.path())
      }
      const first = await convert(files[0])
      const second = await convert(files[1])
      expect(second.equals(first)).toBe(false)

      await openTool(page, "/pdf-to-jpg")
      expect((await convert(files[1])).equals(second)).toBe(true)
    })
  })

  context("when a person picks another quality or file", () => {
    it("takes the outdated images away", async ({ page }) => {
      await add(page, await pdf("scan.pdf", [a4]))
      await button(page, "Convert to JPG").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()

      await page.getByText("300 DPI, for printing").click()
      await expect(page.getByRole("radio", { name: "High" })).toBeChecked()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await button(page, "Convert to JPG").click()
      const file = await download(page, "Download")
      expect(await look(page, file)).toMatchObject({ width: 2479, height: 3508 })

      await add(page, await pdf("other.pdf", [a4, a4, a4]))
      await expect(page.getByText("3 pages")).toBeVisible()
      await expect(page.getByText("scan.pdf")).toHaveCount(0)
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
    })
  })

  context("when a page is very large", () => {
    it("says that its image has fewer dots per inch", async ({ page }) => {
      await add(page, await pdf("poster.pdf", [[7200, 5000]]))
      await button(page, "Convert to JPG").click()
      await expect(page.getByText("Very large pages have fewer dots per inch")).toBeVisible()
      const { width, height } = await look(page, await download(page, "Download"))
      expect(width * height).toBeLessThan(16_100_000)
    })
  })

  context("when the connection drops before a font has loaded", () => {
    it("says that it failed, and works on the next try", async ({ page, context: browser }) => {
      await add(page, await pdf("scan.pdf", [a4]))
      await expect(button(page, "Convert to JPG")).toBeEnabled()
      await browser.route("**/LiberationSans-*", (route) => route.abort())
      await button(page, "Convert to JPG").click()
      await expect(page.getByText("The PDF couldn't be converted.")).toBeVisible()
      await expect(button(page, "Remove scan.pdf")).toBeVisible()

      await browser.unroute("**/LiberationSans-*")
      await button(page, "Convert to JPG").click()
      expect(await look(page, await download(page, "Download"))).toMatchObject({ hasText: true })
    })
  })

  context("when a PDF has colors in a profile", () => {
    it("shows them as a browser shows the photo", async ({ page }) => {
      const { file, colors } = await wide(page)
      await add(page, file)
      await button(page, "Convert to JPG").click()
      const [green = [], red = []] = colors
      expectColors(
        [green, red],
        [
          [0, 207, 52],
          [248, 59, 53],
        ],
      )
      // The photo above, its bare pixels below.
      expectColors(await quarters(page, await download(page, "Download")), [green, red])
    })

    it("says that it failed if their engine can't be loaded", async ({
      page,
      context: browser,
    }) => {
      const { file, colors } = await wide(page)
      await add(page, file)
      await expect(button(page, "Convert to JPG")).toBeEnabled()
      await browser.route("**/qcms_bg-*", (route) => route.abort())
      await button(page, "Convert to JPG").click()
      await expect(page.getByText("The PDF couldn't be converted.")).toBeVisible()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)

      await browser.unroute("**/qcms_bg-*")
      await button(page, "Convert to JPG").click()
      expectColors(await quarters(page, await download(page, "Download")), colors)
    })
  })

  context("when the tool's own code can't be loaded", () => {
    it("keeps the file, and checks it on the next try", async ({
      page,
      context: browser,
      expectAccessible,
    }) => {
      const file = await pdf("scan.pdf", [a4])
      await browser.setOffline(true)
      await add(page, file)
      await expect(page.getByText("The tool couldn't be loaded.")).toBeVisible()
      await expect(button(page, "Remove scan.pdf")).toBeVisible()
      await expectAccessible()

      await browser.setOffline(false)
      await button(page, "Try again").click()
      await expect(page.getByText("1 page")).toBeVisible()
      await expect(button(page, "Try again")).toHaveCount(0)
    })

    it("says so if only the part that reads files is missing", async ({
      page,
      context: browser,
    }) => {
      // The browser doesn't let a test block what a worker's own worker loads, so this one is told
      // to load something that isn't there.
      let broken = 0
      await browser.route("**/_astro/worker-*.js", async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        const changed = body.replace(/parser\.worker-[\w-]+\.js/, "parser.worker-gone.js")
        if (changed !== body) broken += 1
        // Or WebKit would still have the broken one at the next try.
        const headers = { ...response.headers(), "cache-control": "no-store" }
        await route.fulfill({ response, headers, body: changed })
      })
      await add(page, await pdf("scan.pdf", [a4]))
      await expect(page.getByText("The tool couldn't be loaded.")).toBeVisible()
      await expect(button(page, "Remove scan.pdf")).toBeVisible()
      expect(broken).toBe(1)

      await browser.unroute("**/_astro/worker-*.js")
      await button(page, "Try again").click()
      await button(page, "Convert to JPG").click()
      expect(await look(page, await download(page, "Download"))).toMatchObject({ hasText: true })
    })
  })

  context("when the same file is picked again", () => {
    it("replaces it, and takes its images away", async ({ page }) => {
      const file = await pdf("scan.pdf", [a4])
      await add(page, file)
      await button(page, "Convert to JPG").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()

      await add(page, file)
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await expect(button(page, "Convert to JPG")).toBeEnabled()
      await expect(page.getByText("can't be used")).toHaveCount(0)
    })
  })

  context("when a page can't be drawn", () => {
    it("says which one", async ({ page }) => {
      // The second page points to something that isn't in the file.
      const pages = "<< /Type /Pages /Count 2 /Kids [3 0 R 9 0 R] >>"
      await add(page, written("holed.pdf", [catalog, pages, page1]))
      await button(page, "Convert to JPG").click()
      await expect(page.getByText("Page 2 can't be drawn, so no images were made.")).toBeVisible()
      await expect(button(page, "Remove holed.pdf")).toBeVisible()
    })
  })

  context("when the browser hides what is on a canvas", () => {
    it("says so, rather than make images of noise", async ({ page, expectAccessible }) => {
      await hideCanvas(page)
      await openTool(page, "/pdf-to-jpg")
      await add(page, await pdf("scan.pdf", [a4]))
      await expect(
        page.getByText("This browser blocks pages from making images, so scan.pdf can't"),
      ).toBeVisible()
      await expect(button(page, "Convert to JPG")).toHaveCount(0)
      await expectAccessible()
    })
  })

  context("when a file can't be used", () => {
    const upload = (name: string, text: string): Upload => ({
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(text),
    })

    it("says why, and takes the next one", async ({ page, expectAccessible }) => {
      const locked = { userPassword: "secret", ownerPassword: "secret" }
      await add(page, await pdf("locked.pdf", [a4], locked))
      await expect(page.getByText("locked.pdf is protected with a password")).toBeVisible()
      const restricted = { ownerPassword: "owner", permissions: { copying: false } }
      await add(page, await pdf("restricted.pdf", [a4], restricted))
      await expect(page.getByText("restricted.pdf is protected with a password")).toBeVisible()
      const pages = "<< /Type /Pages /Count 1 /Kids [3 0 R] >>"
      const key = "<< /Filter /Adobe.PubSec /SubFilter /adbe.pkcs7.s5 /V 4 /Length 128 >>"
      const ids = "/Encrypt 4 0 R /ID [<00> <00>] "
      await add(page, written("signed.pdf", [catalog, pages, page1, key], ids))
      await expect(page.getByText("signed.pdf is protected with a certificate.")).toBeVisible()
      await add(page, upload("fake.pdf", "not a PDF"))
      await expect(page.getByText("fake.pdf isn't a PDF")).toBeVisible()
      await add(page, upload("broken.pdf", "%PDF-1.7 cut"))
      await expect(page.getByText("broken.pdf is damaged")).toBeVisible()
      await expect(page.getByText("fake.pdf")).toHaveCount(0)
      await expectAccessible()

      await add(page, await pdf("good.pdf", [a4]))
      await expect(button(page, "Convert to JPG")).toBeEnabled()
      await expect(page.getByText("broken.pdf")).toHaveCount(0)
    })
  })
})
