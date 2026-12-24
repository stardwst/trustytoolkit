import { readFile } from "node:fs/promises"

import type { Download, Page } from "@playwright/test"

import { datedCopies, datesIn, hideCanvas } from "./pictures.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const fixtures = new URL("../../tools/heic-to-jpg/fixtures/", import.meta.url)

/** A photo from an iPhone that was held upright, of an arrow that points up. */
const arrow = await readFile(new URL("arrow.heic", fixtures))
/** Three small pictures in one file. */
const several = await readFile(new URL("several.heic", fixtures))
/** Plain red in Display P3, stated as numbers instead of a color profile. */
const displayP3 = await readFile(new URL("display-p3.heic", fixtures))
/** A photo with more Exif than a JPG can hold. */
const longExif = await readFile(new URL("long-exif.heic", fixtures))

const heic = (name: string, buffer: Buffer) => ({ name, mimeType: "image/heic", buffer })

const add = (page: Page, ...files: ReturnType<typeof heic>[]) =>
  page.locator('input[type="file"]').setInputFiles(files)

const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true })

const saved = async (page: Page, press: () => Promise<void>): Promise<Download> => {
  const download = page.waitForEvent("download")
  await press()
  return download
}

/** Twelve megapixels take a while when all the tests share a machine. */
const converted = (page: Page) =>
  expect(page.getByText("Your JPG is ready.")).toBeVisible({ timeout: 20_000 })

/** The color a browser shows in the middle of a JPG, in sRGB. */
const colorOf = (page: Page, jpeg: Buffer) =>
  page.evaluate(async (data) => {
    const response = await fetch(`data:image/jpeg;base64,${data}`)
    const image = await createImageBitmap(await response.blob())
    const paint = new OffscreenCanvas(image.width, image.height).getContext("2d")
    paint?.drawImage(image, 0, 0)
    const { data: pixel = [] } = paint?.getImageData(32, 32, 1, 1) ?? {}
    return Array.from(pixel).slice(0, 3)
  }, jpeg.toString("base64"))

const downloaded = async (page: Page, name: string): Promise<Buffer> =>
  readFile(await (await saved(page, () => link(page, name).click())).path())

/** What a browser shows for a JPG: its size, and how dark its rows are at the arrow's tip and foot. */
const shown = (page: Page, jpeg: Buffer) =>
  page.evaluate(async (data) => {
    const response = await fetch(`data:image/jpeg;base64,${data}`)
    const image = await createImageBitmap(await response.blob())
    const canvas = new OffscreenCanvas(image.width, image.height)
    const paint = canvas.getContext("2d")
    paint?.drawImage(image, 0, 0)
    const darkIn = (row: number) =>
      (paint?.getImageData(0, row, image.width, 1).data ?? []).filter(
        (value, at) => at % 4 === 0 && value < 80,
      ).length
    return { width: image.width, height: image.height, tip: darkIn(450), foot: darkIn(2875) }
  }, jpeg.toString("base64"))

describe("HEIC to JPG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/heic-to-jpg")
  })

  context("when a person adds a photo from an iPhone", () => {
    it("gives them an upright JPG without its details", async ({ page, expectAccessible }) => {
      await add(page, heic("IMG_0001.HEIC", arrow))
      await converted(page)
      await expectAccessible()

      const file = await saved(page, () => link(page, "Download JPG").click())
      expect(file.suggestedFilename()).toBe("IMG_0001.jpg")
      const jpeg = await readFile(await file.path())
      const { width, height, tip, foot } = await shown(page, jpeg)
      expect([width, height]).toEqual([3024, 4032])
      expect(tip).toBeGreaterThan(0)
      expect(foot).toBeGreaterThan(tip * 3)
      expect(jpeg.includes("ICC_PROFILE")).toBe(true)
      expect(jpeg.includes("iPhone 8 Plus")).toBe(false)
    })

    it(
      "keeps the details if they want them, and doesn't turn it twice",
      anyScreen,
      async ({ page }) => {
        await add(page, heic("IMG_0001.HEIC", arrow))
        await converted(page)
        const keep = page.getByRole("checkbox", { name: "Keep the date, location and camera" })
        await expect(keep).not.toBeChecked()
        await keep.focus()
        await page.keyboard.press("Space")
        await expect(keep).toBeChecked()

        const file = await saved(page, () => link(page, "Download JPG").click())
        const jpeg = await readFile(await file.path())
        expect(jpeg.includes("iPhone 8 Plus")).toBe(true)
        expect(jpeg.includes("2018:07:31 14:52:07")).toBe(true)
        expect(await shown(page, jpeg)).toMatchObject({ width: 3024, height: 4032 })
      },
    )
  })

  context("when a person adds several files", () => {
    it("gives them each JPG, or all in one ZIP", async ({ page, expectAccessible }) => {
      await add(page, heic("arrow.heic", arrow), heic("dogs.heif", several))
      await expect(page.getByText("4 JPGs are ready.")).toBeVisible({ timeout: 20_000 })
      await expect(page.getByText("A file holds more than one picture.")).toBeVisible()
      await expectAccessible()

      const one = await saved(page, () => link(page, "Download dogs-2.jpg").click())
      expect(one.suggestedFilename()).toBe("dogs-2.jpg")
      const all = await saved(page, () =>
        page.getByRole("button", { name: "Download all as ZIP" }).click(),
      )
      expect(all.suggestedFilename()).toBe("jpg-photos.zip")
      const zip = await readFile(await all.path())
      for (const name of ["arrow.jpg", "dogs-1.jpg", "dogs-2.jpg", "dogs-3.jpg"]) {
        expect(zip.includes(name)).toBe(true)
      }
    })
  })

  context("when a photo states its colors as numbers", () => {
    it("gives them a JPG that shows those colors", anyScreen, async ({ page }) => {
      await add(page, heic("red.heic", displayP3))
      await converted(page)
      const [red = 0, green = 255, blue = 0] = await colorOf(
        page,
        await downloaded(page, "Download JPG"),
      )
      // Display P3 (230, 40, 40) is about sRGB (251, 0, 18). Unconverted it stays as it was.
      expect(red).toBeGreaterThan(245)
      expect(green).toBeLessThan(12)
      expect(blue).toBeGreaterThan(8)
      expect(blue).toBeLessThan(28)
    })

    it("names the photo whose colors can't be kept", async ({ page, expectAccessible }) => {
      const logarithmic = Buffer.from(displayP3)
      // The second of the numbers is the curve.
      logarithmic.writeUInt16BE(9, logarithmic.indexOf("colrnclx") + 10)
      await add(page, heic("red.heic", displayP3), heic("log.heic", logarithmic))
      await expect(page.getByText("log.heic states its colors in a way")).toBeVisible()
      await expect(page.getByText("red.heic states its colors")).toHaveCount(0)
      await expectAccessible()
    })
  })

  context("when a photo's details are too large for a JPG", () => {
    it("says so, and offers to keep none", async ({ page, expectAccessible }) => {
      await add(page, heic("panorama.heic", longExif))
      await converted(page)
      await expect(
        page.getByText("The date, location and camera details in panorama.heic are too large"),
      ).toBeVisible()
      await expect(page.getByRole("checkbox")).toHaveCount(0)
      await expectAccessible()
    })
  })

  context("when a person downloads photos with old file dates as a ZIP", () => {
    it("dates them by their files only with the details", anyScreen, async ({ page }, info) => {
      const taken = new Date(2019, 4, 4, 13, 14, 16)
      // The second is before the first date that a ZIP can say.
      const paths = [
        ...(await datedCopies(info, arrow, taken, ["first.heic"])),
        ...(await datedCopies(info, arrow, new Date(1970, 5, 1), ["second.heic"])),
      ]
      await page.locator('input[type="file"]').setInputFiles(paths)
      await expect(page.getByText("2 JPGs are ready.")).toBeVisible({ timeout: 30_000 })
      const zipped = async () => {
        const all = await saved(page, () =>
          page.getByRole("button", { name: "Download all as ZIP" }).click(),
        )
        return datesIn(await readFile(await all.path()))
      }
      const year = new Date().getFullYear()
      expect((await zipped()).map((date) => date.getFullYear())).toEqual([year, year])
      await page.getByRole("checkbox", { name: "Keep the date, location and camera" }).focus()
      await page.keyboard.press("Space")
      const [first, second] = await zipped()
      expect(first).toEqual(taken)
      expect(second?.getFullYear()).toBe(year)
    })
  })

  context("when the browser hides what is on a canvas", () => {
    it("still gives them the picture, and not noise", anyScreen, async ({ page }) => {
      await hideCanvas(page)
      await openTool(page, "/heic-to-jpg")
      await add(page, heic("IMG_0001.HEIC", arrow))
      await converted(page)
      const jpeg = await downloaded(page, "Download JPG")
      const { width, height, tip, foot } = await shown(page, jpeg)
      expect([width, height]).toEqual([3024, 4032])
      expect(tip).toBeGreaterThan(0)
      expect(foot).toBeGreaterThan(tip * 3)
      expect(jpeg.includes("ICC_PROFILE")).toBe(true)
    })
  })

  context("while a photo is converted", () => {
    it("tells screen readers which one", anyScreen, async ({ page }) => {
      const decoder = Promise.withResolvers<void>()
      // A worker's requests are only seen on the context.
      await page.context().route("**/*.wasm", async (route) => {
        await decoder.promise
        await route.continue()
      })
      const announced = page.locator("output.sr-only")
      await expect(announced).toBeEmpty()
      await add(page, heic("dogs.heic", several))
      await expect(announced).toHaveText("Converting dogs.heic")
      decoder.resolve()
      await expect(page.getByText("3 JPGs are ready.")).toBeVisible()
      await expect(announced).toBeEmpty()
    })
  })

  context("when some files can't be converted", () => {
    it("says why, and converts the others", async ({ page, expectAccessible }) => {
      await add(
        page,
        heic("cut.heic", arrow.subarray(0, 400_000)),
        heic("shared.heic", Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
        heic("notes.heic", Buffer.from("not a photo")),
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") },
        heic("dogs.heic", several),
      )
      await expect(page.getByText("3 JPGs are ready.")).toBeVisible()
      await expect(page.getByText("cut.heic is damaged")).toBeVisible()
      await expect(page.getByText("shared.heic is already a JPG.")).toBeVisible()
      await expect(page.getByText("notes.heic isn't a HEIC photo.")).toBeVisible()
      await expect(page.getByText("scan.pdf isn't a HEIC photo.")).toBeVisible()
      await expectAccessible()
    })
  })

  context("when a person removes the photo", () => {
    it("starts over", async ({ page }) => {
      await add(page, heic("dogs.heic", several))
      await expect(page.getByText("3 JPGs are ready.")).toBeVisible()
      await page.getByRole("button", { name: "Remove dogs.heic" }).click()
      await expect(page.getByRole("link", { name: /^Download/ })).toHaveCount(0)
      const picker = page.getByRole("button", { name: "Choose HEIC photos or drop" })
      await expect(picker).toBeFocused()
    })
  })

  it(
    "loads the decoder from this site, only once it is needed, and sends nothing",
    anyScreen,
    async ({ page }) => {
      const requests: { method: string; url: URL }[] = []
      page.on("request", (request) => {
        const url = new URL(request.url())
        if (url.protocol.startsWith("http")) requests.push({ method: request.method(), url })
      })
      await page.reload()
      await page.locator("astro-island:not([ssr])").first().waitFor({ state: "attached" })
      const decoders = () => requests.filter(({ url }) => url.pathname.endsWith(".wasm"))
      expect(decoders()).toEqual([])
      await add(page, heic("dogs.heic", several))
      await expect(page.getByText("3 JPGs are ready.")).toBeVisible()
      expect(decoders()).toHaveLength(1)
      expect(new Set(requests.map(({ method }) => method))).toEqual(new Set(["GET"]))
      expect(new Set(requests.map(({ url }) => url.host))).toEqual(
        new Set([new URL(page.url()).host]),
      )
    },
  )
})
