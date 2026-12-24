import type { Page } from "@playwright/test"

import {
  add,
  button,
  download,
  draw,
  expectNothingSent,
  look,
  namesIn,
  turnedPng,
  type Upload,
} from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const compress = (page: Page) => button(page, "Compress PNGs").click()

const choose = (page: Page, strength: string) => page.getByText(strength, { exact: true }).click()

/** How a PNG stores its colors: 3 is a list of at most 256. */
const colorType = ({ buffer }: Upload) => buffer[25]

/** How many colors that list has. */
const colorsIn = ({ buffer }: Upload) => buffer.readUInt32BE(buffer.indexOf("PLTE") - 4) / 3

const animated = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
  ...(["acTL", "IEND"] as const).map((name) =>
    Buffer.concat([Buffer.alloc(4), Buffer.from(name), Buffer.alloc(4)]),
  ),
])

describe("Compress PNG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/compress-png")
  })

  context("when a person wants no loss", () => {
    it("packs the image, says that all that shows is kept, and keeps it", async ({
      page,
      expectAccessible,
    }) => {
      const logo = await draw(page, "logo.png", { width: 400, height: 300, look: "logo" })
      await expectNothingSent(page, async () => {
        await add(page, logo)
        await choose(page, "Lossless")
        await expectAccessible()
        await compress(page)
        await expect(page.getByText("Your PNG is ready.")).toBeVisible({ timeout: 20_000 })
        await expect(page.getByText(/^Now .+ smaller$/)).toBeVisible()
        await expect(
          page.getByText("Everything you can see is kept", { exact: true }),
        ).toBeVisible()
        await expectAccessible()
      })
      const result = await download(page)
      expect(result.name).toBe("logo-compressed.png")
      expect(result.buffer.length).toBeLessThan(logo.buffer.length)
      const [before, after] = [await look(page, logo), await look(page, result)]
      const places = Array.from({ length: 100 }, (_, at) => [(at % 10) / 9, (at - (at % 10)) / 90])
      for (const [x = 0, y = 0] of places) expect(after.at(x, y)).toEqual(before.at(x, y))
    })
  })

  context("when a person chooses fewer colors", () => {
    it("reduces them, and keeps the transparency", anyScreen, async ({ page }) => {
      const logo = await draw(page, "logo.png", { width: 400, height: 300, look: "logo" })
      await add(page, logo)
      const lengths: number[] = []
      for (const strength of ["Lossless", "Balanced", "Strong"]) {
        /* oxlint-disable no-await-in-loop */
        await choose(page, strength)
        await compress(page)
        const result = await download(page)
        lengths.push(result.buffer.length)
        if (strength === "Lossless") continue
        expect(colorType(result)).toBe(3)
        expect(colorsIn(result)).toBeLessThanOrEqual(256)
        await expect(page.getByText("Everything you can see is kept")).toHaveCount(0)
        const picture = await look(page, result)
        expect(picture.at(0, 0)[3]).toBe(0)
        expect(picture.at(0.5, 0.5)[3]).toBe(255)
        expect(picture.at(0.5, 0.5)[0]).toBeGreaterThan(220)
        /* oxlint-enable no-await-in-loop */
      }
      const [lossless = 0, balanced = 0, strong = 0] = lengths
      expect(balanced).toBeLessThan(lossless)
      expect(strong).toBeLessThanOrEqual(balanced)
    })
  })

  context("when a PNG only says how to turn it", () => {
    it("hands it over upright, and says so", anyScreen, async ({ page }) => {
      const flat = await draw(page, "side.png", { width: 40, height: 20, look: "logo" })
      await add(page, turnedPng(flat))
      await choose(page, "Lossless")
      await compress(page)
      const file = await download(page)
      expect(file.buffer.includes("eXIf")).toBe(false)
      const picture = await look(page, file)
      expect([picture.width, picture.height]).toEqual([20, 40])
    })
  })

  context("when an image has to fit an upload limit", () => {
    it("gets under it, with fewer pixels if need be", anyScreen, async ({ page }) => {
      await add(page, await draw(page, "form.png", { width: 600, height: 400 }))
      await choose(page, "Size limit")
      const limit = page.getByRole("textbox", { name: "Largest size for each image, in KB" })
      await expect(limit).toHaveValue("500")
      await limit.fill("1")
      await compress(page)
      await expect(page.getByText(/pixels, to fit the limit/)).toBeVisible({ timeout: 20_000 })
      const result = await download(page)
      expect(result.buffer.length).toBeLessThanOrEqual(1000)
      expect(result.buffer.subarray(1, 4).toString()).toBe("PNG")
    })
  })

  context("when a person compresses several images", () => {
    it("gives all in one ZIP", anyScreen, async ({ page }) => {
      const size = { width: 300, height: 200, look: "logo" } as const
      await add(page, await draw(page, "a.png", size), await draw(page, "b.png", size))
      await compress(page)
      const zip = await download(page, "Download all as ZIP")
      expect(zip.name).toBe("compressed-pngs.zip")
      expect(namesIn(zip)).toEqual(["a-compressed.png", "b-compressed.png"])
    })
  })

  context("when some files are something else", () => {
    it("says what they are and which tool takes them, and keeps the others", async ({
      page,
      expectAccessible,
    }) => {
      const size = { width: 300, height: 200 }
      const photo = await draw(page, "beach.jpg", size)
      const webp = await draw(page, "card.webp", size)
      await add(
        page,
        await draw(page, "good.png", { ...size, look: "logo" }),
        photo,
        // Its content decides what a file is.
        { ...photo, name: "renamed.png", mimeType: "image/png" },
        { ...webp, name: "web.png", mimeType: "image/png" },
        {
          name: "iphone.heic",
          mimeType: "image/heic",
          buffer: Buffer.from("\0\0\0\x18ftypheic\0\0\0\0"),
        },
        { name: "wave.png", mimeType: "image/png", buffer: animated },
        { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not an image") },
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") },
      )
      await expect(page.getByText("beach.jpg is a JPG.")).toBeVisible()
      await expect(page.getByText("renamed.png is a JPG.")).toBeVisible()
      await expect(page.getByText("web.png is a WebP image.")).toBeVisible()
      await expect(page.getByText("iphone.heic is a HEIC photo")).toBeVisible()
      await expect(page.getByText("wave.png is animated.")).toBeVisible()
      await expect(page.getByText("fake.png is text, not a picture.")).toBeVisible()
      await expect(page.getByText("scan.pdf is a PDF.")).toBeVisible()
      for (const [name, address, count] of [
        ["Compress JPG", "/compress-jpg", 2],
        ["Compress Image", "/compress-image", 1],
        ["HEIC to JPG", "/heic-to-jpg", 1],
      ] as const) {
        /* oxlint-disable no-await-in-loop */
        const links = page.getByRole("link", { name })
        await expect(links).toHaveCount(count)
        await expect(links.first()).toHaveAttribute("href", address)
        await expect(links.first()).toHaveAttribute("target", "_blank")
        /* oxlint-enable no-await-in-loop */
      }
      await expectAccessible()
      await compress(page)
      expect((await download(page)).name).toBe("good-compressed.png")
    })
  })

  it(
    "asks the server for the same, whatever is added and chosen",
    anyScreen,
    async ({ page, browser }) => {
      // It opens the page once for each file, for two at a time.
      it.slow()
      const during = (file: Upload, strength: string) =>
        requestsDuring(browser, "/compress-png", async (tab) => {
          await add(tab, file)
          await choose(tab, strength)
          await compress(tab)
          await expect(tab.getByText("Your PNG is ready.")).toBeVisible()
        })
      const small = { width: 60, height: 40 }
      const photo = await draw(page, "photo.png", small)
      const other = await draw(page, "Звіт.png", small)
      const [first, second] = await Promise.all([
        // Only this one needs the part that reduces colors.
        during(photo, "Balanced"),
        during(other, "Lossless"),
      ])
      expect(first.filter((path) => path.endsWith(".wasm"))).toHaveLength(2)
      expect(second).toEqual(first)
      const refused = (buffer: Buffer, reason: string) =>
        requestsDuring(browser, "/compress-png", async (tab) => {
          await add(tab, { name: "a.png", mimeType: "image/png", buffer })
          await expect(tab.getByText(reason)).toBeVisible()
        })
      const [limited, cut] = await Promise.all([
        during(photo, "Size limit"),
        refused(photo.buffer.subarray(0, 200), "a.png is damaged"),
      ])
      expect(limited).toEqual(first)
      // One that turns out to be broken asks for all of it too, to the end.
      expect(cut).toEqual(first)
      // What isn't taken asks for nothing, as if nothing had been added.
      expect(await refused(Buffer.from("?"), "a.png is text")).toEqual([])
    },
  )
})
