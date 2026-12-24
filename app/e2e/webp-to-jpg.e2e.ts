import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { datedCopies, datesIn, hideCanvas } from "./pictures.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

/** 64 by 48 pixels. The left is see-through, the middle partly, and the right solid. */
const sample = await readFile(new URL("../../image/fixtures/transparent.webp", import.meta.url))

/** The start of an animated WebP. */
const animated = Buffer.from("RIFF\x1a\0\0\0WEBPANIM\x06\0\0\0\0\0\0\0\0\0", "latin1")

const webp = (name: string, buffer = sample) => ({ name, mimeType: "image/webp", buffer })

const add = (page: Page, ...files: ReturnType<typeof webp>[]) =>
  page.locator('input[type="file"]').setInputFiles(files)

const download = async (page: Page, press: () => Promise<void>) => {
  const started = page.waitForEvent("download")
  await press()
  const file = await started
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) }
}

/** The colors a browser shows at the left, in the middle and at the right. */
const colorsOf = (page: Page, image: Buffer) =>
  page.evaluate(async (data) => {
    const response = await fetch(`data:image/jpeg;base64,${data}`)
    const bitmap = await createImageBitmap(await response.blob())
    const paint = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")
    paint?.drawImage(bitmap, 0, 0)
    return [4, 30, 60].map((x) => Array.from(paint?.getImageData(x, 24, 1, 1).data ?? []))
  }, image.toString("base64"))

describe("WebP to JPG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/webp-to-jpg")
  })

  context("when a person adds an image", () => {
    it("gives them a JPG, white where it was see-through", async ({ page, expectAccessible }) => {
      await add(page, webp("logo.webp"))
      await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      await expect(
        page.getByText("An image has see-through areas. They are white now"),
      ).toBeVisible()
      await expectAccessible()
      const { name, bytes } = await download(page, () =>
        page.getByRole("link", { name: "Download JPG" }).click(),
      )
      expect(name).toBe("logo.jpg")
      const [left] = await colorsOf(page, bytes)
      expect(left?.every((value) => value > 250)).toBe(true)
    })
  })

  context("when a person adds several images", () => {
    it("gives them each JPG, or all in one ZIP", async ({ page, expectAccessible }) => {
      await add(page, webp("a.webp"), webp("b.webp"))
      await expect(page.getByText("2 JPGs are ready.")).toBeVisible()
      await expectAccessible()
      const one = await download(page, () =>
        page.getByRole("link", { name: "Download b.jpg", exact: true }).click(),
      )
      expect(one.name).toBe("b.jpg")
      const all = await download(page, () =>
        page.getByRole("button", { name: "Download all as ZIP" }).click(),
      )
      expect(all.name).toBe("jpg-images.zip")
      expect(all.bytes.includes("a.jpg")).toBe(true)
      expect(all.bytes.includes("b.jpg")).toBe(true)
    })
  })

  context("when the browser hides what is on a canvas", () => {
    it("still gives them the image's colors, and not noise", anyScreen, async ({ page }) => {
      await add(page, webp("logo.webp"))
      await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      const usual = await download(page, () =>
        page.getByRole("link", { name: "Download JPG" }).click(),
      )
      await hideCanvas(page)
      await openTool(page, "/webp-to-jpg")
      await add(page, webp("logo.webp"))
      await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      const { bytes } = await download(page, () =>
        page.getByRole("link", { name: "Download JPG" }).click(),
      )
      const expected = (await colorsOf(page, usual.bytes)).flat()
      const found = (await colorsOf(page, bytes)).flat()
      // Two encoders don't round alike, least of all in a sample this busy. Noise is far further off.
      found.forEach((value, at) => expect(Math.abs(value - (expected[at] ?? 0))).toBeLessThan(32))
    })
  })

  context("when a person downloads images with old file dates as a ZIP", () => {
    it("doesn't date them by their files", anyScreen, async ({ page }, info) => {
      const paths = await datedCopies(info, sample, new Date(2019, 4, 4), ["a.webp", "b.webp"])
      await page.locator('input[type="file"]').setInputFiles(paths)
      await expect(page.getByText("2 JPGs are ready.")).toBeVisible()
      const all = await download(page, () =>
        page.getByRole("button", { name: "Download all as ZIP" }).click(),
      )
      const year = new Date().getFullYear()
      expect(datesIn(all.bytes).map((date) => date.getFullYear())).toEqual([year, year])
    })
  })

  context("when some files can't be converted", () => {
    it("says why, and converts the others", async ({ page, expectAccessible }) => {
      await add(
        page,
        webp("party.webp", animated),
        webp("cut.webp", sample.subarray(0, 60)),
        webp("notes.webp", Buffer.from("not an image")),
        { name: "photo.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") },
        webp("logo.webp"),
      )
      await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      await expect(page.getByText("party.webp is animated.")).toBeVisible()
      await expect(page.getByText("cut.webp is damaged.")).toBeVisible()
      await expect(page.getByText("notes.webp isn't a WebP image.")).toBeVisible()
      await expect(page.getByText("photo.gif isn't a WebP image.")).toBeVisible()
      await expect(page.getByRole("button", { name: "Remove logo.webp" })).toBeVisible()
      await expectAccessible()
    })
  })

  it("sends nothing anywhere", anyScreen, async ({ page }) => {
    const sent: string[] = []
    page.on("request", (request) => {
      if (request.method() !== "GET") sent.push(request.url())
    })
    await add(page, webp("logo.webp"))
    await expect(page.getByText("Your JPG is ready.")).toBeVisible()
    expect(sent).toEqual([])
  })
})
