import { readFile, rm, writeFile } from "node:fs/promises"
import { crc32, deflateSync } from "node:zlib"

import { PDFDocument, PDFRawStream } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { broken, draw, turnedPng, turnedWebp } from "./images.ts"
import { hideCanvas, limitCanvas } from "./pictures.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

type Upload = { name: string; mimeType: string; buffer: Buffer }

const types = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }

/** An image that the browser makes itself, of the kind that the name says. */
const image = async (page: Page, name: string, width: number, height: number): Promise<Upload> => {
  const mimeType = types[name.split(".").at(-1) as keyof typeof types]
  const bytes = await page.evaluate(
    async ([type, w, h]) => {
      const canvas = new OffscreenCanvas(w, h)
      const drawing = canvas.getContext("2d")
      if (drawing === null) throw new Error("There is no canvas.")
      drawing.fillStyle = "teal"
      drawing.fillRect(0, 0, w, h / 2)
      return [...new Uint8Array(await (await canvas.convertToBlob({ type })).arrayBuffer())]
    },
    [mimeType, width, height] as const,
  )
  return { name, mimeType, buffer: Buffer.from(bytes) }
}

/** The same photo from a phone that was held sideways, with a note about who took it. */
const sideways = ({ buffer, ...file }: Upload): Upload => {
  const tiff = "49492a00080000000100120103000100000006000000"
  const content = Buffer.concat([
    Buffer.from("Exif\0\0"),
    Buffer.from(tiff, "hex"),
    Buffer.from("Ann"),
  ])
  const head = Buffer.from([0xff, 0xe1, 0, content.length + 2])
  return {
    ...file,
    buffer: Buffer.concat([buffer.subarray(0, 2), head, content, buffer.subarray(2)]),
  }
}

/** A part of a PNG: its length, its kind, what is in it, and a checksum of the last two. */
const chunk = (type: string, data: Buffer): Buffer => {
  const content = Buffer.concat([Buffer.from(type), data])
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(data.length)
  checksum.writeUInt32BE(crc32(content))
  return Buffer.concat([length, content, checksum])
}

/**
 * An opaque PNG of 40 by 20 black pixels, which goes into the PDF as it is, unlike the browser's
 * own. It says that it was held sideways.
 */
const turned = (name: string): Upload => {
  const header = Buffer.from([0, 0, 0, 40, 0, 0, 0, 20, 8, 2, 0, 0, 0])
  const rows = deflateSync(Buffer.alloc((1 + 40 * 3) * 20))
  const exif = Buffer.from("49492a00080000000100120103000100000006000000", "hex")
  return {
    name,
    mimeType: types.png,
    buffer: Buffer.concat([
      Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
      chunk("IHDR", header),
      chunk("eXIf", exif),
      chunk("IDAT", rows),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  }
}

const add = (page: Page, ...files: Upload[]) =>
  page.locator('input[type="file"]').setInputFiles(files)

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

const pick = async (page: Page, list: string, option: string) => {
  await page.getByRole("combobox", { name: list }).click()
  await page.getByRole("option", { name: option }).click()
}

const downloaded = async (page: Page, name = "images.pdf") => {
  const download = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe(name)
  const bytes = await readFile(await file.path())
  return { bytes, doc: await PDFDocument.load(bytes) }
}

/** Each page's width and height, rounded to points. */
const sizes = (doc: PDFDocument): number[][] =>
  doc.getPages().map((sheet) => [sheet.getWidth(), sheet.getHeight()].map(Math.round))

describe("JPG to PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/jpg-to-pdf")
  })

  context("when a person adds images", () => {
    it("gives them one PDF in the order they chose", async ({ page, expectAccessible }) => {
      await add(page, await image(page, "a.jpg", 400, 200))
      await add(page, await image(page, "b.png", 200, 200), await image(page, "c.webp", 100, 200))
      await expect(page.getByText("3 images")).toBeVisible()
      await button(page, "Move c.webp up").click()
      await button(page, "Move c.webp up").press("Enter")
      await expect(page.locator("li img")).toHaveCount(3)
      await expectAccessible()

      await button(page, "Create PDF").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
      const { doc } = await downloaded(page)
      expect(sizes(doc)).toEqual([
        [75, 150],
        [300, 150],
        [150, 150],
      ])
    })

    it("sends nothing anywhere", anyScreen, async ({ page }) => {
      const sent: string[] = []
      page.on("request", (request) => {
        if (request.method() !== "GET") sent.push(request.url())
      })
      await add(page, await image(page, "a.jpg", 400, 200))
      await button(page, "Create PDF").click()
      await downloaded(page, "a.pdf")
      expect(sent).toEqual([])
    })
  })

  context("when a photo comes from a phone", anyScreen, () => {
    it("turns it upright, with its quality kept and its notes left out", async ({ page }) => {
      const upright = await image(page, "photo.jpg", 400, 200)
      const photo = sideways(upright)
      expect(photo.buffer.includes("Ann")).toBe(true)
      await add(page, photo)
      await button(page, "Create PDF").click()
      const { doc, bytes } = await downloaded(page, "photo.pdf")
      expect(sizes(doc)).toEqual([[150, 300]])
      expect(bytes.includes("Ann")).toBe(false)
      const streams = doc.context
        .enumerateIndirectObjects()
        .flatMap(([, object]) => (object instanceof PDFRawStream ? [object.contents] : []))
      const pixels = upright.buffer.subarray(upright.buffer.indexOf(Buffer.from([0xff, 0xda])))
      expect(streams.some((stream) => Buffer.from(stream).includes(pixels))).toBe(true)
    })
  })

  context("when a PNG says that it is sideways", () => {
    it("turns its page as the list shows it", anyScreen, async ({ page }) => {
      await add(page, turned("scan.png"))
      const shown = page.locator("li img")
      await expect(shown).toHaveJSProperty("naturalWidth", 20)
      await expect(shown).toHaveJSProperty("naturalHeight", 40)
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page, "scan.pdf")).doc)).toEqual([[15, 30]])
    })
  })

  context("when an image has to be drawn, and says that it is sideways", () => {
    it("turns its page as the list shows it", anyScreen, async ({ page }) => {
      const size = { width: 80, height: 40 }
      await add(page, turnedPng(await draw(page, "logo.png", { ...size, look: "logo" })))
      await add(page, turnedWebp(await draw(page, "photo.webp", size)))
      await expect(page.locator("li img")).toHaveCount(2)
      for (const thumbnail of await page.locator("li img").all()) {
        /* oxlint-disable no-await-in-loop */
        await expect(thumbnail).toHaveJSProperty("naturalWidth", 40)
        await expect(thumbnail).toHaveJSProperty("naturalHeight", 80)
        /* oxlint-enable no-await-in-loop */
      }
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page)).doc)).toEqual([
        [30, 60],
        [30, 60],
      ])
    })
  })

  context("when an image is damaged but still opens", () => {
    it("draws it anew, and says so", async ({ page, expectAccessible }) => {
      const photo = await draw(page, "a.jpg", { width: 320, height: 200 })
      await add(page, photo, { ...broken(photo), name: "b.jpg" })
      await button(page, "Create PDF").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expect(page.getByText("b.jpg is damaged, so its picture was saved anew.")).toBeVisible()
      await expect(page.getByText("a.jpg is damaged")).toHaveCount(0)
      await expectAccessible()
    })
  })

  context("when a sideways PNG is larger than a canvas can be", () => {
    it("is taken all the same", anyScreen, async ({ page }) => {
      const drawn = await draw(page, "large.png", { width: 1200, height: 900, look: "logo" })
      await limitCanvas(page, 1_000_000)
      await openTool(page, "/jpg-to-pdf")
      await add(page, turnedPng(drawn))
      await expect(page.locator("li img")).toHaveJSProperty("naturalHeight", 120)
      await expect(page.getByText("damaged")).toHaveCount(0)
      await button(page, "Create PDF").click()
      const [[width = 0, height = 0] = []] = sizes((await downloaded(page, "large.pdf")).doc)
      expect(height / width).toBeCloseTo(4 / 3, 1)
    })
  })

  context("when the browser hides what is on a canvas", () => {
    it("takes what needs no drawing, and names the rest", async ({ page, expectAccessible }) => {
      // Drawn first, as the page can't make images either afterwards.
      const photo = await image(page, "photo.jpg", 400, 200)
      const graphic = await image(page, "graphic.webp", 200, 200)
      await hideCanvas(page)
      await openTool(page, "/jpg-to-pdf")
      await add(page, photo, graphic)
      await expect(
        page.getByText("This browser blocks pages from reading images, so graphic.webp can't"),
      ).toBeVisible()
      // The list shows the photo itself, and not a small one full of noise.
      await expect(page.locator("li img")).toHaveJSProperty("naturalWidth", 400)
      await expectAccessible()
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page, "photo.pdf")).doc)).toEqual([[300, 150]])
    })
  })

  context("when a person wants paper", () => {
    it("fits the images on it, and takes an outdated result away", async ({
      page,
      expectAccessible,
    }) => {
      const files = [await image(page, "a.jpg", 400, 200), await image(page, "b.jpg", 200, 400)]
      await add(page, ...files)
      await button(page, "Create PDF").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()

      await pick(page, "Page size", "A4")
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await expectAccessible()
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page)).doc)).toEqual([
        [842, 595],
        [595, 842],
      ])

      await pick(page, "Page size", "US Letter")
      await pick(page, "Orientation", "Portrait")
      await page.getByText("Leave a white margin").click()
      await expect(page.getByRole("checkbox", { name: "Leave a white margin" })).toBeChecked()
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page)).doc)).toEqual([
        [612, 792],
        [612, 792],
      ])
    })
  })

  context("when some files can't be used", () => {
    it("says why, and keeps the others", async ({ page, expectAccessible }) => {
      const good = await image(page, "good.jpg", 400, 200)
      const jpeg = (name: string, buffer: Buffer) => ({ name, mimeType: "image/jpeg", buffer })
      await add(
        page,
        good,
        jpeg("cut.jpg", good.buffer.subarray(0, 300)),
        jpeg("iphone.jpg", Buffer.from("\0\0\0\x18ftypheic\0\0\0\0")),
        jpeg("fake.jpg", Buffer.from("not an image")),
        { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") },
      )
      await expect(page.getByText("cut.jpg is damaged.")).toBeVisible()
      await expect(page.getByText("iphone.jpg is a HEIC photo.")).toBeVisible()
      await expect(page.getByRole("link", { name: "HEIC to JPG" })).toHaveAttribute(
        "href",
        "/heic-to-jpg",
      )
      await expect(page.getByText("fake.jpg is text, not a picture.")).toBeVisible()
      await expect(page.getByText("notes.txt is text, not a picture.")).toBeVisible()
      await expectAccessible()
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page, "good.pdf")).doc)).toEqual([[300, 150]])
    })
  })

  context("when the tool's own code can't be loaded", () => {
    it("keeps the list, and checks it on the next try", async ({
      page,
      context: browser,
      expectAccessible,
    }) => {
      const files = [await image(page, "a.jpg", 400, 200), await image(page, "b.jpg", 200, 200)]
      await browser.setOffline(true)
      await add(page, ...files)
      await expect(page.getByText("The tool couldn't be loaded.")).toBeVisible()
      await expect(button(page, "Remove a.jpg")).toBeVisible()
      await expect(button(page, "Remove b.jpg")).toBeVisible()
      await expect(button(page, "Create PDF")).toBeDisabled()
      await expectAccessible()

      await browser.setOffline(false)
      await button(page, "Try again").click()
      await expect(page.locator("li img")).toHaveCount(2)
      await button(page, "Create PDF").click()
      expect(sizes((await downloaded(page)).doc)).toHaveLength(2)
    })
  })

  context("when an image is gone by the time of the conversion", () => {
    it("says that it failed, and keeps the list", anyScreen, async ({ page }, testInfo) => {
      const paths = await Promise.all(
        [await image(page, "a.jpg", 40, 20), await image(page, "b.jpg", 40, 20)].map(
          async ({ name, buffer }) => {
            const path = testInfo.outputPath(name)
            await writeFile(path, buffer)
            return path
          },
        ),
      )
      await page.locator('input[type="file"]').setInputFiles(paths)
      await expect(button(page, "Create PDF")).toBeEnabled()
      await rm(paths[1] ?? "")
      await button(page, "Create PDF").click()
      await expect(page.getByText("The PDF couldn't be created.")).toBeVisible()
      await expect(button(page, "Remove a.jpg")).toBeVisible()
      await expect(button(page, "Remove b.jpg")).toBeVisible()
    })
  })
})
