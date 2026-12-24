import type { Locator, Page } from "@playwright/test"

import {
  add,
  button,
  download,
  draw,
  expectNothingSent,
  fromPhone,
  look,
  place,
  turnedPng,
  turnedWebp,
  type Upload,
} from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true })
const edge = (page: Page, name: string) => page.getByRole("slider", { name, exact: true })
const frame = (page: Page) => button(page, "Move the frame")

/** Width, height, and the distance from the left and the top, as the fields show them. */
const numbers = async (page: Page): Promise<number[]> =>
  Promise.all(
    ["Width", "Height", "From the left", "From the top"].map(async (name) =>
      Number(await field(page, name).inputValue()),
    ),
  )

const open = async (page: Page, file: Upload) => {
  await add(page, file)
  await expect(frame(page)).toBeVisible()
}

/** Drags as far as asked, but not out of the window. */
const drag = async (page: Page, handle: Locator, x: number, y: number) => {
  await handle.evaluate((element) => element.scrollIntoView({ block: "center" }))
  const [box, window] = [await handle.boundingBox(), page.viewportSize()]
  if (box === null || window === null) throw new Error("There is nothing to drag.")
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const end = {
    x: Math.min(Math.max(start.x + x, 1), window.width - 2),
    y: Math.min(Math.max(start.y + y, 1), window.height - 2),
  }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2)
  await page.mouse.move(end.x, end.y)
  await page.mouse.up()
}

const crop = async (page: Page) => {
  await button(page, "Crop image").click()
  return look(page, await download(page))
}

describe("Crop Image", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/crop-image")
  })

  context("when a person types the size they need", () => {
    it("gives exactly that part, upright, and doesn't say where it was taken", async ({
      page,
      expectAccessible,
    }) => {
      const photo = fromPhone(await draw(page, "me.jpg", { width: 640, height: 480 }))
      await expectNothingSent(page, async () => {
        await open(page, photo)
        await expect(page.getByText("480 × 640 pixels")).toBeVisible()
        await expect(page.getByText("is compressed again")).toBeVisible()
        await expectAccessible()
        await field(page, "Width").fill("200")
        await field(page, "Height").fill("300")
        await field(page, "From the left").fill("270")
        await field(page, "From the top").fill("15")
        expect(await numbers(page)).toEqual([200, 300, 270, 15])
        await button(page, "Crop image").click()
        await expect(page.getByText("Your image is ready: 200 × 300 pixels")).toBeVisible()
        await expectAccessible()
      })

      const result = await download(page)
      expect(result.name).toBe("me-cropped.jpg")
      expect(result.mimeType).toBe("image/jpeg")
      expect(result.buffer.includes(place)).toBe(false)
      const picture = await look(page, result)
      expect([picture.width, picture.height]).toEqual([200, 300])
      // Turned to the right, the light half is on the right. It starts at 240.
      expect(picture.at(0, 0.5)[1]).toBeGreaterThan(150)

      await field(page, "From the left").fill("20")
      await expect(page.getByText("Your image is ready")).toHaveCount(0)
      expect((await crop(page)).at(0.9, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when a person drags the frame", () => {
    it("moves it, and pulls its edges and corners, within the image", async ({ page }) => {
      await open(page, await draw(page, "a.png", { width: 300, height: 200 }))
      expect(await numbers(page)).toEqual([240, 160, 30, 20])
      await drag(page, page.locator('[data-corner="bottom-right"]'), -60, -40)
      const [width = 0, height = 0, left, top] = await numbers(page)
      expect([left, top]).toEqual([30, 20])
      expect(width).toBeLessThan(230)
      expect(height).toBeLessThan(150)

      await drag(page, frame(page), 2000, 2000)
      expect(await numbers(page)).toEqual([width, height, 300 - width, 200 - height])
      await drag(page, page.locator('[data-edge="left"]'), -2000, 50)
      expect(await numbers(page)).toEqual([300, height, 0, 200 - height])
      const picture = await crop(page)
      expect([picture.width, picture.height]).toEqual([300, height])
    })
  })

  context("when a person only has a keyboard", () => {
    it("moves the frame and its edges, and says where they are", async ({
      page,
      expectAccessible,
    }) => {
      // The page shows it at least as large as it is, so one press is one pixel.
      await open(page, await draw(page, "a.png", { width: 300, height: 200 }))
      await frame(page).focus()
      await page.keyboard.press("ArrowRight")
      await page.keyboard.press("Shift+ArrowUp")
      expect(await numbers(page)).toEqual([240, 160, 31, 10])
      await expect(page.getByText("31 pixels from the left, 10 from the top")).toBeAttached()

      await page.keyboard.press("Tab")
      await expect(edge(page, "Left edge")).toBeFocused()
      await page.keyboard.press("Shift+ArrowRight")
      expect(await numbers(page)).toEqual([230, 160, 41, 10])
      await expect(edge(page, "Left edge")).toHaveAttribute("aria-valuetext", "41 of 300 pixels")
      await expectAccessible()

      // Up moves the edge up, although its distance from the top gets smaller.
      await edge(page, "Top edge").press("ArrowUp")
      expect(await numbers(page)).toEqual([230, 161, 41, 9])
      await edge(page, "Bottom edge").press("End")
      expect(await numbers(page)).toEqual([230, 191, 41, 9])
    })
  })

  context("when a screen reader on a phone sets an edge", () => {
    it("follows it, as it would any other slider", async ({ page }) => {
      await open(page, await draw(page, "a.png", { width: 300, height: 200 }))
      await edge(page, "Right edge").fill("150")
      expect(await numbers(page)).toEqual([120, 160, 30, 20])
    })
  })

  context("when a person chooses proportions", () => {
    it("keeps them, whatever is moved or typed", async ({ page }) => {
      await open(page, await draw(page, "a.webp", { width: 300, height: 200 }))
      await page.getByRole("combobox", { name: "Proportions" }).click()
      await page.getByRole("option", { name: "1:1, square" }).click()
      expect(await numbers(page)).toEqual([200, 200, 50, 0])
      await field(page, "Height").fill("90")
      expect((await numbers(page)).slice(0, 2)).toEqual([90, 90])
      await edge(page, "Right edge").press("Shift+ArrowRight")
      expect((await numbers(page)).slice(0, 2)).toEqual([100, 100])
      const { width, height } = await crop(page)
      expect([width, height]).toEqual([100, 100])

      await open(page, await draw(page, "b.webp", { width: 200, height: 400 }))
      await expect(page.getByText("200 × 400 pixels")).toBeVisible()
      expect(await numbers(page)).toEqual([200, 200, 0, 100])
    })
  })

  context("when a number can't be used", () => {
    it("says which can, and waits", async ({ page, expectAccessible }) => {
      await open(page, await draw(page, "a.png", { width: 300, height: 200 }))
      await field(page, "Width").fill("301")
      await expect(page.getByText("Enter a whole number from 1 to 300.")).toBeVisible()
      await expect(button(page, "Crop image")).toBeDisabled()
      await expectAccessible()
      await field(page, "Width").fill("300")
      await expect(page.getByText("Enter a whole number")).toHaveCount(0)
      await expect(button(page, "Crop image")).toBeEnabled()
    })
  })

  context("when an image is transparent", () => {
    it("stays that way, and keeps its colors", async ({ page }) => {
      await open(page, await draw(page, "logo.png", { width: 300, height: 200, look: "logo" }))
      await expect(page.getByText("is compressed again")).toHaveCount(0)
      const picture = await crop(page)
      expect([picture.width, picture.height]).toEqual([240, 160])
      expect(picture.at(0, 0)[3]).toBe(0)
      expect(picture.at(0.5, 0.5)[0]).toBeGreaterThan(245)
      expect(picture.at(0.5, 0.5)[3]).toBe(255)
    })
  })

  for (const [kind, turned] of [
    [
      "PNG",
      async (page: Page) => turnedPng(await draw(page, "a.png", { width: 320, height: 200 })),
    ],
    [
      "WebP",
      async (page: Page) =>
        turnedWebp(await draw(page, "a.webp", { width: 320, height: 200, quality: 0.1 })),
    ],
  ] as const) {
    context(`when a ${kind} only says how to turn it`, () => {
      it("shows it upright, and crops what the frame shows", async ({ page }) => {
        await open(page, await turned(page))
        await expect(page.getByText("200 × 320 pixels")).toBeVisible()
        await field(page, "Width").fill("200")
        await field(page, "Height").fill("320")
        const picture = await crop(page)
        expect([picture.width, picture.height]).toEqual([200, 320])
        expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
        expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
      })
    })
  }

  context("when a file can't be used", () => {
    it("says why, and takes the next one", async ({ page }) => {
      const good = await draw(page, "good.png", { width: 40, height: 30 })
      await add(page, { ...good, name: "cut.png", buffer: good.buffer.subarray(0, 60) })
      await expect(page.getByText("cut.png is damaged, or too big for this device.")).toBeVisible()
      await open(page, good)
      await expect(page.getByText("cut.png is damaged")).toHaveCount(0)
    })
  })

  context("when images of different formats are cropped", () => {
    it("asks the server for the same, in the same order", async ({ page }) => {
      const lists: string[][] = []
      for (const [name, kind] of [
        ["photo.jpg", "photo"],
        ["logo.png", "logo"],
        ["Żółw.webp", "photo"],
      ] as const) {
        /* oxlint-disable no-await-in-loop */
        const file = await draw(page, name, { width: 300, height: 200, look: kind })
        const asked: string[] = []
        const note = (request: { url: () => string }) => {
          if (request.url().startsWith("http")) asked.push(new URL(request.url()).pathname)
        }
        await openTool(page, "/crop-image")
        await page.waitForLoadState("networkidle")
        page.context().on("request", note)
        await open(page, file)
        await button(page, "Crop image").click()
        await expect(page.getByText("Your image is ready")).toBeVisible()
        await page.waitForLoadState("networkidle")
        page.context().off("request", note)
        lists.push(asked)
        /* oxlint-enable no-await-in-loop */
      }
      const [first = []] = lists
      expect(first.filter((path) => path.endsWith(".wasm"))).toHaveLength(3)
      expect(lists).toEqual([first, first, first])
    })
  })
})
