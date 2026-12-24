import type { Page } from "@playwright/test"

import { add, button, draw, expectNothingSent, fromPhone, type Upload } from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

const green = "#00655f"
const orange = "#ff8000"

/**
 * Green on the left and orange on the right, with one red pixel at 300, 50 and a strip at the bottom
 * that is mostly see-through.
 */
const flag = async (page: Page, name = "flag.png"): Promise<Upload> => {
  const text = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(400, 200)
    const brush = canvas.getContext("2d")!
    const fill = (color: string, ...area: [number, number, number, number]) => {
      brush.fillStyle = color
      brush.fillRect(...area)
    }
    fill("#00655f", 0, 0, 220, 180)
    fill("#ff8000", 220, 0, 180, 180)
    fill("#ff0000", 300, 50, 1, 1)
    fill("rgb(0 0 255 / 0.4)", 0, 180, 400, 20)
    const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())
    return btoa(String.fromCharCode(...bytes))
  })
  return { name, mimeType: "image/png", buffer: Buffer.from(text, "base64") }
}

const spot = (page: Page) => button(page, "Pick a color from the image")
const field = (page: Page, name: "left" | "top") =>
  page.getByRole("textbox", { name: `Pixels from the ${name}` })
const picked = (page: Page) => page.getByRole("region", { name: "The picked color" })

const open = async (page: Page, file: Upload) => {
  await add(page, file)
  await expect(spot(page)).toBeVisible()
}

/** A place on the page, from shares of the image's width and height. */
const placeOf = async (page: Page, x: number, y: number) => {
  await spot(page).scrollIntoViewIfNeeded()
  const box = await spot(page).boundingBox()
  if (box === null) throw new Error("The image isn't there.")
  return [box.x + box.width * x, box.y + box.height * y] as const
}

/** Keeps what the page copies, or doesn't let it. Playwright can't allow it in every browser. */
const watchClipboard = (page: Page, allowed: boolean) =>
  page.addInitScript((lets) => {
    const texts: string[] = []
    Object.assign(globalThis, { texts })
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (!lets) throw new DOMException("Not allowed", "NotAllowedError")
          texts.push(text)
        },
      },
    })
  }, allowed)

describe("Image Color Picker", () => {
  context("when a person presses on the image", () => {
    it("gives the color there in three ways", async ({ page, expectAccessible }) => {
      await openTool(page, "/image-color-picker")
      const file = await flag(page)
      await expectNothingSent(page, async () => {
        await open(page, file)
        await page.mouse.click(...(await placeOf(page, 0.9, 0.5)))
        await expect(picked(page)).toContainText(orange)
        await expect(picked(page)).toContainText("rgb(255, 128, 0)")
        await expect(picked(page)).toContainText("hsl(30, 100%, 50%)")
      })
      await expectAccessible()
    })

    it("follows until the button is let go", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await page.mouse.move(...(await placeOf(page, 0.9, 0.5)))
      await page.mouse.down()
      await expect(picked(page)).toContainText(orange)
      await page.mouse.move(...(await placeOf(page, 0.1, 0.5)), { steps: 4 })
      await expect(picked(page)).toContainText(green)
      await page.mouse.up()
      await page.mouse.move(...(await placeOf(page, 0.9, 0.5)), { steps: 4 })
      await expect(field(page, "left")).toHaveValue(/^(39|40|41)$/)
      await expect(picked(page)).toContainText(green)
    })
  })

  context("when a person only has a keyboard", () => {
    it("finds a single pixel, and says where it is", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await field(page, "left").fill("298")
      await field(page, "top").fill("50")
      await expect(picked(page)).toContainText(orange)
      await spot(page).focus()
      await page.keyboard.press("ArrowRight")
      await page.keyboard.press("ArrowRight")
      await expect(picked(page)).toContainText("#ff0000")
      await expect(page.getByText("#ff0000, 300 from the left, 50 from the top")).toBeAttached()
      await page.keyboard.press("ArrowDown")
      await expect(picked(page)).toContainText(orange)
      await page.keyboard.press("Shift+ArrowLeft")
      await expect(field(page, "left")).toHaveValue("280")
    })
  })

  context("when a person types a number that isn't in the image", () => {
    it("says which are, and stays where it was", async ({ page, expectAccessible }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await field(page, "left").fill("390")
      await expect(picked(page)).toContainText(orange)
      await field(page, "left").fill("400")
      await expect(page.getByText("Enter a whole number from 0 to 399.")).toBeVisible()
      await expect(picked(page)).toContainText(orange)
      await expectAccessible()
    })
  })

  context("when a part of the image is see-through", () => {
    it("says how much, in a longer code that doesn't push the image down", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      const before = await placeOf(page, 0, 0)
      await field(page, "top").fill("190")
      await expect(picked(page)).toContainText("#0000ff66")
      await expect(picked(page)).toContainText("rgba(0, 0, 255, 0.4)")
      expect(await placeOf(page, 0, 0)).toEqual(before)
    })
  })

  context("when a person wants the main colors", () => {
    it("lists them, and goes to the one they choose", async ({ page }) => {
      await watchClipboard(page, true)
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      const list = page.getByRole("region", { name: "Main colors" })
      await expect(list.getByRole("listitem")).toHaveText([green, orange])
      await list.getByRole("button", { name: orange }).click()
      await expect(picked(page)).toContainText(orange)
      await button(page, "Copy all").click()
      await expect(page.getByText("Copied all main colors")).toBeAttached()
      expect(await page.evaluate(() => Reflect.get(globalThis, "texts"))).toEqual([
        `${green}\n${orange}`,
      ])
    })
  })

  context("when a person copies a code", () => {
    it("puts it on the clipboard, and says so", async ({ page }) => {
      await watchClipboard(page, true)
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await button(page, "Copy RGB").click()
      await expect(page.getByText("Copied rgb(0, 101, 95)")).toBeAttached()
      await expect(button(page, "Copied RGB")).toHaveText("Copied")
      expect(await page.evaluate(() => Reflect.get(globalThis, "texts"))).toEqual([
        "rgb(0, 101, 95)",
      ])
      // Another color hasn't been copied yet.
      await field(page, "left").fill("390")
      await expect(button(page, "Copy RGB")).toHaveText("Copy")
    })

    it("says so when the browser doesn't allow it", async ({ page }) => {
      await watchClipboard(page, false)
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await button(page, "Copy HEX").click()
      await expect(picked(page)).toContainText("The browser didn't allow copying.")
    })
  })

  context("when a photo was taken with the phone on its side", () => {
    it("reads it the way it is shown", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      const photo = await draw(page, "photo.jpg", { width: 300, height: 200 })
      await open(page, fromPhone(photo))
      await expect(page.getByText("200 × 300 pixels")).toBeVisible()
      // Its light upper half is now on the right.
      const light = async (left: string) => {
        await field(page, "left").fill(left)
        const [, middle = ""] = /rgb\(\d+, (\d+),/.exec(await picked(page).innerText()) ?? []
        return Number(middle)
      }
      await expect.poll(() => light("180")).toBeGreaterThan(150)
      await expect.poll(() => light("20")).toBeLessThan(90)
    })
  })

  context("when a file can't be used", () => {
    it("says why, and takes the next one", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      const good = await flag(page)
      await add(page, { ...good, name: "cut.png", buffer: good.buffer.subarray(0, 60) })
      await expect(page.getByText("cut.png is damaged, or too big for this device.")).toBeVisible()
      await open(page, good)
      await expect(page.getByText("cut.png is damaged")).toHaveCount(0)
    })
  })

  context("when images of different formats are opened, and different colors picked", () => {
    it("asks the server for the same, in the same order", async ({ page }) => {
      const lists: string[][] = []
      for (const [name, left] of [
        ["photo.jpg", "10"],
        ["logo.png", "200"],
        ["Żółw.webp", "299"],
      ] as const) {
        /* oxlint-disable no-await-in-loop */
        const file = await draw(page, name, { width: 300, height: 200 })
        const asked: string[] = []
        const note = (request: { url: () => string }) => {
          if (request.url().startsWith("http")) asked.push(new URL(request.url()).pathname)
        }
        await openTool(page, "/image-color-picker")
        await page.waitForLoadState("networkidle")
        page.context().on("request", note)
        await open(page, file)
        await field(page, "left").fill(left)
        await expect(picked(page)).toContainText("rgb(")
        await page.waitForLoadState("networkidle")
        page.context().off("request", note)
        lists.push(asked)
        /* oxlint-enable no-await-in-loop */
      }
      const [first = []] = lists
      expect(first.length).toBeGreaterThan(0)
      expect(lists).toEqual([first, first, first])
    })
  })
})
