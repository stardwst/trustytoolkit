import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { add, download, expectNothingSent, look, namesIn, saved, type Upload } from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const fixtures = new URL("../../image/fixtures/heic/", import.meta.url)

/** A photo from an iPhone that was held upright, of an arrow that points up. */
const arrow = await readFile(new URL("arrow.heic", fixtures))
/** Three small pictures in one file. */
const several = await readFile(new URL("several.heic", fixtures))
/** Plain red in Display P3, stated as numbers instead of a color profile. */
const displayP3 = await readFile(new URL("display-p3.heic", fixtures))

const heic = (name: string, buffer: Buffer): Upload => ({ name, mimeType: "image/heic", buffer })

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0])
const webp = Buffer.from("RIFF\x04\0\0\0WEBP", "latin1")

/** Twelve megapixels take a while when all the tests share a machine. */
const converted = (page: Page) =>
  expect(page.getByText("Your PNG is ready.")).toBeVisible({ timeout: 40_000 })

const hidden = "The PNGs don't have the date, location and camera details of your photos."

describe("HEIC to PNG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/heic-to-png")
  })

  context("when a person adds a photo from an iPhone", () => {
    it("gives them an upright PNG, and says that its details are left out", async ({
      page,
      expectAccessible,
    }) => {
      it.slow()
      await expectNothingSent(page, async () => {
        await add(page, heic("IMG_0001.HEIC", arrow))
        await converted(page)
      })
      await expect(page.getByText(hidden)).toBeVisible()
      await expectAccessible()

      const file = await download(page, "Download PNG")
      expect(file.name).toBe("IMG_0001.png")
      expect(file.buffer.subarray(1, 4).toString()).toBe("PNG")
      // Its size, as the header of a PNG has it. The camera saved it lying on its side.
      expect([file.buffer.readUInt32BE(16), file.buffer.readUInt32BE(20)]).toEqual([3024, 4032])
      expect(file.buffer.includes("iCCP")).toBe(true)
      expect(file.buffer.includes("iPhone 8 Plus")).toBe(false)
    })
  })

  context("when a photo states its colors as numbers", () => {
    it("gives them a PNG that shows those colors", anyScreen, async ({ page }) => {
      await add(page, heic("red.heic", displayP3))
      await converted(page)
      await expect(page.getByText(hidden)).toHaveCount(0)
      const picture = await look(page, await download(page, "Download PNG"))
      const [red = 0, green = 255, blue = 0] = picture.at(0.5, 0.5)
      // Display P3 (230, 40, 40) is about sRGB (251, 0, 18). Unconverted it stays as it was.
      expect(red).toBeGreaterThan(245)
      expect(green).toBeLessThan(12)
      expect(blue).toBeGreaterThan(8)
      expect(blue).toBeLessThan(28)
    })
  })

  context("when a person adds several files", () => {
    it("gives them each PNG, or all in one ZIP", async ({ page, expectAccessible }) => {
      await add(page, heic("red.heic", displayP3), heic("dogs.heif", several))
      await expect(page.getByText("4 PNGs are ready.")).toBeVisible()
      await expect(page.getByText("Each became a PNG of its own.")).toBeVisible()
      await expectAccessible()
      expect((await download(page, "Download dogs-2.png")).name).toBe("dogs-2.png")
      const zip = await saved(page, page.getByRole("button", { name: "Download all as ZIP" }))
      expect(zip.name).toBe("png-photos.zip")
      expect(namesIn(zip)).toEqual(["red.png", "dogs-1.png", "dogs-2.png", "dogs-3.png"])
    })
  })

  context("when some files are something else", () => {
    it("says what they are and which tool takes them, and converts the others", async ({
      page,
      expectAccessible,
    }) => {
      await add(
        page,
        heic("cut.heic", several.subarray(0, 20_000)),
        heic("notes.heic", Buffer.from("not a photo")),
        heic("shared.heic", jpeg),
        heic("sticker.heic", webp),
        heic("logo.heic", Buffer.from("\x89PNG\r\n\x1a\n", "latin1")),
        { name: "beach.jpg", mimeType: "image/jpeg", buffer: jpeg },
        { name: "card.webp", mimeType: "image/webp", buffer: webp },
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") },
        heic("dogs.heic", several),
      )
      await expect(page.getByText("3 PNGs are ready.")).toBeVisible()
      await expect(page.getByText("cut.heic is damaged")).toBeVisible()
      await expect(page.getByText("notes.heic is text, not a picture.")).toBeVisible()
      await expect(page.getByText("scan.pdf is a PDF.")).toBeVisible()
      await expect(page.getByText("shared.heic is a JPG.")).toBeVisible()
      await expect(page.getByText("beach.jpg is a JPG.")).toBeVisible()
      await expect(page.getByText("logo.heic is already a PNG")).toBeVisible()
      await expect(page.getByText("sticker.heic is a WebP image.")).toBeVisible()
      await expect(page.getByText("card.webp is a WebP image.")).toBeVisible()
      const other = page.getByRole("link", { name: "JPG to PNG" })
      await expect(other).toHaveCount(2)
      await expect(other.first()).toHaveAttribute("href", "/jpg-to-png")
      const links = page.getByRole("link", { name: "WebP to PNG" })
      await expect(links).toHaveCount(2)
      await expect(links.first()).toHaveAttribute("href", "/webp-to-png")
      await expect(links.first()).toHaveAttribute("target", "_blank")
      await expectAccessible()
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ browser }) => {
    // It opens the page once for each file, for two at a time.
    it.slow()
    const during = (file: Upload, outcome: string) =>
      requestsDuring(browser, "/heic-to-png", async (page) => {
        await add(page, file)
        await expect(page.getByText(outcome)).toBeVisible()
      })
    const [first, second] = await Promise.all([
      during(heic("dogs.heic", several), "3 PNGs are ready."),
      during(heic("Звіт.heic", displayP3), "Your PNG is ready."),
    ])
    expect(first.filter((path) => path.endsWith(".wasm"))).toHaveLength(1)
    expect(second).toEqual(first)
    const [cut, fake] = await Promise.all([
      during(heic("cut.heic", several.subarray(0, 20_000)), "cut.heic is damaged"),
      during(heic("fake.heic", jpeg), "fake.heic is a JPG"),
    ])
    // One that turns out to be broken asks for all of it too, to the end.
    expect(cut).toEqual(first)
    // What isn't taken asks for nothing, as if nothing had been added.
    expect(fake).toEqual([])
  })
})
