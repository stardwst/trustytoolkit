import { rm, writeFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import {
  add,
  button,
  download,
  draw,
  expectNothingSent,
  fromPhone,
  look,
  namesIn,
  place,
  turnedPng,
  turnedWebp,
  type Upload,
} from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true })

describe("Resize Image", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/resize-image")
  })

  context("when a person sets one side", () => {
    it("works out the other, and gives the image that size", async ({ page, expectAccessible }) => {
      const photo = fromPhone(await draw(page, "me.jpg", { width: 640, height: 480 }))
      await expectNothingSent(page, async () => {
        await add(page, photo)
        await expect(page.getByText("480 × 640 pixels")).toBeVisible()
        await expect(page.getByText("Enter a new width or height.")).toBeVisible()
        await expect(button(page, "Resize images")).toBeDisabled()
        await field(page, "Width").fill("240")
        await expect(field(page, "Height")).toHaveValue("320")
        await expect(page.getByText("480 × 640 → 240 × 320 pixels")).toBeVisible()
        await expectAccessible()
        await button(page, "Resize images").click()
        await expect(page.getByText("Your image is ready.")).toBeVisible()
        await expectAccessible()
      })

      const result = await download(page)
      expect(result.name).toBe("me-240x320.jpg")
      expect(result.mimeType).toBe("image/jpeg")
      expect(result.buffer.includes(place)).toBe(false)
      const picture = await look(page, result)
      expect([picture.width, picture.height]).toEqual([240, 320])
      // Turned to the right, what was on top is on the right.
      expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
      expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when a WebP only says how to turn it", () => {
    it("hands it over upright, also at the size that it has", async ({ page }) => {
      const size = { width: 320, height: 200, quality: 0.1 }
      const flat = await draw(page, "side.webp", size)
      await add(page, turnedWebp(flat))
      await expect(page.getByText("200 × 320 pixels")).toBeVisible()
      await field(page, "Width").fill("200")
      await button(page, "Resize images").click()
      const picture = await look(page, await download(page))
      expect([picture.width, picture.height]).toEqual([200, 320])
      expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
      expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when a PNG only says how to turn it", () => {
    it("shows its size as people see it, and hands it over upright", async ({ page }) => {
      await add(page, turnedPng(await draw(page, "side.png", { width: 320, height: 200 })))
      await expect(page.getByText("200 × 320 pixels")).toBeVisible()
      await field(page, "Width").fill("100")
      await button(page, "Resize images").click()
      const picture = await look(page, await download(page))
      expect([picture.width, picture.height]).toEqual([100, 160])
      expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
      expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when a person resizes several images by percent", () => {
    it("scales each by itself, and gives all in one ZIP", async ({ page }) => {
      await add(
        page,
        await draw(page, "a.webp", { width: 300, height: 200 }),
        await draw(page, "b.png", { width: 200, height: 300, look: "logo" }),
      )
      // Their sizes push down what is below, also from under a pointer that is just being pressed.
      await expect(page.getByText("300 × 200 pixels")).toBeVisible()
      await expect(page.getByText("200 × 300 pixels")).toBeVisible()
      await page.getByText("Percent", { exact: true }).click()
      await field(page, "Percent of the original size").fill("25")
      await button(page, "Resize images").click()
      await expect(page.getByText("Your images are ready.")).toBeVisible()

      const logo = await look(page, await download(page, "Download b-50x75.png"))
      expect([logo.width, logo.height]).toEqual([50, 75])
      expect(logo.at(0, 0)[3]).toBe(0)
      expect(logo.at(0.5, 0.5)[3]).toBe(255)
      const zip = await download(page, "Download all as ZIP")
      expect(zip.name).toBe("resized-images.zip")
      expect(namesIn(zip)).toEqual(["a-75x50.webp", "b-50x75.png"])
    })
  })

  context("when a person unlocks the proportions", () => {
    it("uses both numbers, and warns of what they do", async ({ page, expectAccessible }) => {
      await add(page, await draw(page, "a.png", { width: 300, height: 200 }))
      await field(page, "Width").fill("150")
      await expect(field(page, "Height")).toHaveValue("100")
      await page.getByText("Keep proportions").click()
      await expect(field(page, "Height")).toHaveValue("100")
      await field(page, "Height").fill("400")
      await expect(page.getByText("the picture will look stretched")).toBeVisible()
      await expect(page.getByText("makes them softer")).toBeVisible()
      await expectAccessible()
      await button(page, "Resize images").click()
      const { width, height } = await look(page, await download(page))
      expect([width, height]).toEqual([150, 400])
    })
  })

  context("when a size isn't possible", () => {
    it("says what is, and doesn't start", async ({ page, expectAccessible }) => {
      await add(page, await draw(page, "wide.png", { width: 300, height: 20 }))
      await field(page, "Width").fill("12.5")
      await expect(page.getByText("Enter a whole number from 1 to 16000.")).toBeVisible()
      await expect(button(page, "Resize images")).toBeDisabled()
      await expectAccessible()
      await field(page, "Height").fill("15000")
      await expect(page.getByText("That's too large for wide.png.")).toBeVisible()
      await expect(button(page, "Resize images")).toBeDisabled()
    })
  })

  context("when a file is gone by the time of the work", () => {
    it("says that it failed, and still gives the other", async ({ page }, testInfo) => {
      const files = await Promise.all(
        ["a.jpg", "b.jpg"].map(async (name) => {
          const { buffer } = await draw(page, name, { width: 300, height: 200 })
          const path = testInfo.outputPath(name)
          await writeFile(path, buffer)
          return path
        }),
      )
      await page.locator('input[type="file"]').setInputFiles(files)
      await field(page, "Width").fill("100")
      await expect(button(page, "Resize images")).toBeEnabled()
      await rm(files[0] ?? "")
      await button(page, "Resize images").click()
      await expect(page.getByText("as the file can't be read. Remove it")).toBeVisible()
      await expect(page.getByText("Some images couldn't be resized.")).toBeVisible()
      expect((await download(page, "Download b-100x67.jpg")).name).toBe("b-100x67.jpg")
      await expect(button(page, "Remove a.jpg")).toBeVisible()
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ page, browser }) => {
    // It opens the page once for each file, for two at a time.
    it.slow()
    const during = (file: Upload) =>
      requestsDuring(browser, "/resize-image", async (tab) => {
        await add(tab, file)
        await field(tab, "Width").fill("30")
        await button(tab, "Resize images").click()
        await expect(tab.getByText("Your image is ready.")).toBeVisible()
      })
    const size = { width: 60, height: 40 }
    const photo = await draw(page, "photo.jpg", size)
    const other = await draw(page, "Звіт.png", size)
    const [first, second] = await Promise.all([during(photo), during(other)])
    expect(first.filter((path) => path.endsWith(".wasm"))).toHaveLength(4)
    expect(second).toEqual(first)
    const refused = (file: Upload, reason: string) =>
      requestsDuring(browser, "/resize-image", async (tab) => {
        await add(tab, file)
        await expect(tab.getByText(reason)).toBeVisible()
      })
    const cut = { ...photo, name: "cut.jpg", buffer: photo.buffer.subarray(0, 300) }
    const [turned, broken] = await Promise.all([
      during(fromPhone(photo)),
      refused(cut, "cut.jpg is damaged"),
    ])
    expect(turned).toEqual(first)
    // One that turns out to be broken asks for all of it too, to the end.
    expect(broken).toEqual(first)
    // What isn't taken asks for nothing, as if nothing had been added.
    expect(await refused({ ...cut, buffer: Buffer.from("?") }, "cut.jpg is text")).toEqual([])
  })
})
