import { crc32 } from "node:zlib"

import { PDFDocument, PDFRawStream } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { add, button, download, draw, expectNothingSent, turnedPng, type Upload } from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const type = "image/png"
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0])
const heic = Buffer.from("\0\0\0\x18ftypheic\0\0\0\0")
const webp = Buffer.from("RIFF\x04\0\0\0WEBP", "latin1")

const part = (name: string, ...content: number[]): Buffer => {
  const body = Buffer.concat([Buffer.from(name), Buffer.from(content)])
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(content.length)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

/** An animated PNG with one frame, which is the image itself. */
const animated = ({ buffer, ...file }: Upload): Upload => {
  // The first part, about the size and the colors, always ends here.
  const [head, rest] = [buffer.subarray(0, 33), buffer.subarray(33)]
  const size = buffer.subarray(16, 24)
  const count = part("acTL", 0, 0, 0, 1, 0, 0, 0, 0)
  // Its number, size and place, how long it shows, and that it takes the place of what was there.
  const frame = part("fcTL", 0, 0, 0, 0, ...size, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 10, 0, 0)
  return { ...file, buffer: Buffer.concat([head, count, frame, rest]) }
}

const made = async (page: Page, name = "images.pdf"): Promise<PDFDocument> => {
  await button(page, "Create PDF").click()
  const file = await download(page)
  expect(file.name).toBe(name)
  return PDFDocument.load(file.buffer)
}

/** Each page's width and height, rounded to points. */
const sizes = (doc: PDFDocument): number[][] =>
  doc.getPages().map((sheet) => [sheet.getWidth(), sheet.getHeight()].map(Math.round))

/** How the images in a PDF are stored: `DCTDecode` is a JPG, `FlateDecode` keeps every pixel. */
const storage = (doc: PDFDocument): string[] =>
  doc.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) => (object instanceof PDFRawStream ? [object.dict.toString()] : []))
    .filter((dict) => dict.includes("/Subtype /Image"))
    .map((dict) => /\/Filter \/(\w+)/.exec(dict)?.[1] ?? "")

const clear = "See-through parts of an image are white in the PDF"

describe("PNG to PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/png-to-pdf")
  })

  context("when a person adds screenshots", () => {
    it("gives them one PDF in the order they chose, with every pixel", async ({
      page,
      expectAccessible,
    }) => {
      await expectNothingSent(page, async () => {
        await add(page, await draw(page, "a.png", { width: 400, height: 200 }))
        await add(page, await draw(page, "b.png", { width: 200, height: 200 }))
        await expect(page.getByText("2 images")).toBeVisible()
        await button(page, "Move b.png up").click()
        await expect(page.locator("li img")).toHaveCount(2)
        await expect(page.getByText(clear)).toHaveCount(0)
        await expectAccessible()
        const doc = await made(page)
        expect(sizes(doc)).toEqual([
          [150, 150],
          [300, 150],
        ])
        expect(storage(doc)).toEqual(["FlateDecode", "FlateDecode"])
      })
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
    })
  })

  context("when an image has see-through parts", () => {
    it("says that they are white in the PDF", async ({ page, expectAccessible }) => {
      const size = { width: 80, height: 40, look: "logo" } as const
      await add(page, turnedPng(await draw(page, "logo.png", size)))
      await expect(page.getByText(clear)).toBeVisible()
      await expectAccessible()
      const doc = await made(page, "logo.pdf")
      expect(sizes(doc)).toEqual([[30, 60]])
      expect(storage(doc)).toEqual(["FlateDecode"])
      await button(page, "Remove logo.png").click()
      await expect(page.getByText(clear)).toHaveCount(0)
    })
  })

  context("when an image is animated", () => {
    it("says that its page shows a still picture", anyScreen, async ({ page }) => {
      await add(page, animated(await draw(page, "wave.png", { width: 80, height: 40 })))
      await expect(page.getByText("wave.png is animated.")).toBeVisible()
      await made(page, "wave.pdf")
    })
  })

  context("when a person wants paper", () => {
    it("fits the images on it, and takes an outdated result away", anyScreen, async ({ page }) => {
      await add(page, await draw(page, "a.png", { width: 400, height: 200 }))
      await button(page, "Create PDF").click()
      const link = page.getByRole("link", { name: "Download" })
      await expect(link).toBeVisible()
      await page.getByRole("combobox", { name: "Page size" }).click()
      await page.getByRole("option", { name: "A4" }).click()
      await expect(link).toHaveCount(0)
      expect(sizes(await made(page, "a.pdf"))).toEqual([[842, 595]])
    })
  })

  context("when some files are something else", () => {
    it("says what they are and which tool takes them, and keeps the others", async ({
      page,
      expectAccessible,
    }) => {
      const good = await draw(page, "good.png", { width: 400, height: 200 })
      await add(
        page,
        good,
        { name: "cut.png", mimeType: type, buffer: good.buffer.subarray(0, 300) },
        { name: "fake.png", mimeType: type, buffer: Buffer.from("not an image") },
        { name: "shared.png", mimeType: type, buffer: jpeg },
        { name: "card.webp", mimeType: "image/webp", buffer: webp },
        { name: "iphone.png", mimeType: type, buffer: heic },
        { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") },
      )
      await expect(page.getByText("cut.png is damaged.")).toBeVisible()
      await expect(page.getByText("fake.png is text, not a picture.")).toBeVisible()
      await expect(page.getByText("notes.txt is text, not a picture.")).toBeVisible()
      await expect(page.getByText("shared.png is a JPG.")).toBeVisible()
      await expect(page.getByText("card.webp is a WebP image.")).toBeVisible()
      await expect(page.getByText("iphone.png is a HEIC photo.")).toBeVisible()
      const all = page.getByRole("link", { name: "JPG to PDF" })
      await expect(all).toHaveCount(2)
      await expect(all.first()).toHaveAttribute("href", "/jpg-to-pdf")
      await expect(all.first()).toHaveAttribute("target", "_blank")
      const converter = page.getByRole("link", { name: "HEIC to PNG" })
      await expect(converter).toHaveAttribute("href", "/heic-to-png")
      await expectAccessible()
      expect(sizes(await made(page, "good.pdf"))).toEqual([[300, 150]])
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ page, browser }) => {
    // It opens the page once for each file, for two at a time.
    it.slow()
    const during = (file: Upload, outcome?: string) =>
      requestsDuring(browser, "/png-to-pdf", async (tab) => {
        await add(tab, file)
        if (outcome === undefined) await made(tab, file.name.replace(".png", ".pdf"))
        else await expect(tab.getByText(outcome)).toBeVisible()
      })
    const size = { width: 60, height: 40 }
    const photo = await draw(page, "photo.png", size)
    const logo = await draw(page, "Звіт.png", { ...size, look: "logo" })
    const [first, second] = await Promise.all([during(photo), during(logo)])
    expect(first).not.toEqual([])
    expect(second).toEqual(first)
    const start = photo.buffer.subarray(0, 100)
    const [cut, fake] = await Promise.all([
      during({ name: "cut.png", mimeType: type, buffer: start }, "cut.png is damaged."),
      during({ name: "fake.png", mimeType: type, buffer: jpeg }, "fake.png is a JPG."),
    ])
    expect(cut).toEqual(first)
    // What isn't taken asks for nothing, as if nothing had been added.
    expect(fake).toEqual([])
  })
})
