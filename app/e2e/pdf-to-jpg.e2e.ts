import { readFile } from "node:fs/promises"

import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib"
import type { Download, Page } from "@playwright/test"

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
