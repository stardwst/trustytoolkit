import { PDFDocument, PDFRawStream } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import {
  add,
  button,
  download,
  draw,
  expectNothingSent,
  turnedWebp,
  type Upload,
} from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const type = "image/webp"
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0])
const heic = Buffer.from("\0\0\0\x18ftypheic\0\0\0\0")
const png = Buffer.from("\x89PNG\r\n\x1a\n", "latin1")

/** A WebP that says it is animated: the mark is a bit of the header that lists what is in it. */
const animated = (file: Upload): Upload => {
  const { buffer, ...rest } = turnedWebp(file)
  const frames = Buffer.from("ANIM\x06\0\0\0\0\0\0\0\0\0", "latin1")
  // Right after that header, which ends here.
  const whole = Buffer.concat([buffer.subarray(0, 30), frames, buffer.subarray(30)])
  whole.writeUInt32LE(whole.length - 8, 4)
  return { ...rest, buffer: whole }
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

describe("WebP to PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/webp-to-pdf")
  })

  context("when a person adds pictures from a website", () => {
    it("gives them one PDF in the order they chose", async ({ page, expectAccessible }) => {
      await expectNothingSent(page, async () => {
        await add(page, await draw(page, "a.webp", { width: 400, height: 200 }))
        await add(page, turnedWebp(await draw(page, "b.webp", { width: 200, height: 80 })))
        await expect(page.getByText("2 images")).toBeVisible()
        await button(page, "Move b.webp up").click()
        await expect(page.locator("li img")).toHaveCount(2)
        await expect(page.getByText(clear)).toHaveCount(0)
        await expectAccessible()
        const doc = await made(page)
        expect(sizes(doc)).toEqual([
          [60, 150],
          [300, 150],
        ])
        expect(storage(doc)).toEqual(["DCTDecode", "DCTDecode"])
      })
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
    })
  })

  context("when an image has see-through parts", () => {
    it("says that they are white in the PDF", async ({ page, expectAccessible }) => {
      await add(page, await draw(page, "logo.webp", { width: 80, height: 40, look: "logo" }))
      await expect(page.getByText(clear)).toBeVisible()
      await expectAccessible()
      expect(sizes(await made(page, "logo.pdf"))).toEqual([[60, 30]])
    })
  })

  context("when an image says that it is animated", () => {
    it(
      "says that only its first picture is shown, or that it can't be opened",
      anyScreen,
      async ({ page }) => {
        await add(page, animated(await draw(page, "wave.webp", { width: 80, height: 40 })))
        // The frames are missing, which browsers take differently.
        await expect(page.getByText(/wave\.webp is (animated|damaged)\./)).toBeVisible()
      },
    )
  })

  context("when a person wants paper", () => {
    it("fits the images on it, and takes an outdated result away", anyScreen, async ({ page }) => {
      await add(page, await draw(page, "a.webp", { width: 400, height: 200 }))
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
      const good = await draw(page, "good.webp", { width: 400, height: 200 })
      await add(
        page,
        good,
        { name: "fake.webp", mimeType: type, buffer: Buffer.from("not an image") },
        { name: "shared.webp", mimeType: type, buffer: jpeg },
        { name: "card.png", mimeType: "image/png", buffer: png },
        { name: "iphone.heic", mimeType: "image/heic", buffer: heic },
        { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") },
      )
      await expect(page.getByText("fake.webp is text, not a picture.")).toBeVisible()
      await expect(page.getByText("notes.txt is text, not a picture.")).toBeVisible()
      await expect(page.getByText("shared.webp is a JPG.")).toBeVisible()
      await expect(page.getByText("card.png is a PNG.")).toBeVisible()
      await expect(page.getByText("iphone.heic is a HEIC photo.")).toBeVisible()
      const all = page.getByRole("link", { name: "JPG to PDF" })
      // For the JPG, for the PNG, and for what HEIC to JPG makes of the HEIC photo.
      await expect(all).toHaveCount(3)
      await expect(
        page.getByText(
          /^iphone\.heic .*HEIC to JPG.* makes a JPG of it, which .*JPG to PDF.* takes\./,
        ),
      ).toBeVisible()
      await expect(all.first()).toHaveAttribute("href", "/jpg-to-pdf")
      await expect(all.first()).toHaveAttribute("target", "_blank")
      const converter = page.getByRole("link", { name: "HEIC to JPG" })
      await expect(converter).toHaveAttribute("href", "/heic-to-jpg")
      await expectAccessible()
      expect(sizes(await made(page, "good.pdf"))).toEqual([[300, 150]])
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ page, browser }) => {
    // It opens the page once for each file, for two at a time.
    it.slow()
    const during = (file: Upload, outcome?: string) =>
      requestsDuring(browser, "/webp-to-pdf", async (tab) => {
        await add(tab, file)
        if (outcome === undefined) await made(tab, file.name.replace(".webp", ".pdf"))
        else await expect(tab.getByText(outcome)).toBeVisible()
      })
    const size = { width: 60, height: 40 }
    const photo = await draw(page, "photo.webp", size)
    const logo = await draw(page, "Звіт.webp", { ...size, look: "logo" })
    const [first, second] = await Promise.all([during(photo), during(logo)])
    expect(first).not.toEqual([])
    expect(second).toEqual(first)
    const start = photo.buffer.subarray(0, 60)
    const [cut, fake] = await Promise.all([
      during({ name: "cut.webp", mimeType: type, buffer: start }, "cut.webp is damaged."),
      during({ name: "fake.webp", mimeType: type, buffer: jpeg }, "fake.webp is a JPG."),
    ])
    expect(cut).toEqual(first)
    // What isn't taken asks for nothing, as if nothing had been added.
    expect(fake).toEqual([])
  })
})
