import { writeFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import {
  add,
  button,
  draw,
  expectNothingSent,
  fromPhone,
  turnedPng,
  type Upload,
} from "./images.ts"
import { displayP3, pngOf, withTables } from "./png.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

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

/** How far the image is below the top of the color's codes, wherever the page is scrolled to. */
const dropOf = async (page: Page): Promise<number> =>
  spot(page).evaluate(
    (image, codes) => {
      if (codes === null) throw new Error("There are no codes.")
      return image.getBoundingClientRect().top - codes.getBoundingClientRect().top
    },
    await picked(page).elementHandle(),
  )

/** Collects all that a screen reader would say from here on. */
const listen = (page: Page) =>
  page.evaluate(() => {
    const said: string[] = []
    Object.assign(globalThis, { said })
    new MutationObserver((changes) => {
      for (const { target } of changes) {
        const element = target instanceof Element ? target : target.parentElement
        const text = element?.closest("output.sr-only")?.textContent
        if (text) said.push(text)
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })

const heard = (page: Page): Promise<string[]> =>
  page.evaluate(() => Reflect.get(globalThis, "said"))

/** Whether the page can be scrolled sideways, which it never should. */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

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
      // Safari's engine rounds the pointer to whole pixels of the page, which are a little larger.
      await expect(field(page, "left")).toHaveValue(/^(38|39|40|41)$/)
      await expect(picked(page)).toContainText(green)
    })
  })

  context("when a person presses anywhere on the image", () => {
    it("gives the pixel under the pointer", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      // Each pixel's color says where it is.
      const file = pngOf("map.png", { width: 250, height: 190, at: (x, y) => [x, y, 99, 255] })
      await open(page, file)
      for (const [x, y] of [
        [0.013, 0.021],
        [0.27, 0.93],
        [0.512, 0.488],
        [0.99, 0.07],
      ] as const) {
        /* oxlint-disable no-await-in-loop */
        const place = await placeOf(page, x, y)
        await page.mouse.click(...place)
        // A browser may round the pointer to whole pixels of the screen, so the fields can be one off.
        await expect
          .poll(async () => Number(await field(page, "left").inputValue()))
          .toBeGreaterThan(x * 250 - 2.5)
        const [left, top] = [
          await field(page, "left").inputValue(),
          await field(page, "top").inputValue(),
        ]
        expect(Math.abs(Number(left) + 0.5 - x * 250)).toBeLessThan(2)
        expect(Math.abs(Number(top) + 0.5 - y * 190)).toBeLessThan(2)
        await expect(picked(page)).toContainText(`rgb(${left}, ${top}, 99)`)
        /* oxlint-enable no-await-in-loop */
      }
    })
  })

  context("when an image is tiny", () => {
    it("shows its pixels with hard edges, as they are", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      const at = (x: number, y: number) =>
        (x + y) % 2 ? ([255, 0, 0, 255] as const) : ([0, 0, 255, 255] as const)
      await open(page, pngOf("icon.png", { width: 16, height: 16, at }))
      const image = page.getByRole("img", { name: "The image icon.png" })
      await expect(image).toHaveCSS("image-rendering", "pixelated")
    })
  })

  context("when an image is much longer than wide", () => {
    it("shows a part that is wide enough to press on, and scrolls", async ({
      page,
      expectAccessible,
    }) => {
      await openTool(page, "/image-color-picker")
      const at = (x: number, y: number) => [x, y % 256, y >> 8, 255] as const
      await open(page, pngOf("page.png", { width: 100, height: 3000, at }))
      const box = await spot(page).boundingBox()
      expect(box?.width).toBe(240)
      expect(await overflow(page)).toBe(0)
      await expect(page.getByText("Scroll it to see the rest.")).toBeVisible()
      // The part that a number leads to comes into view.
      await field(page, "top").fill("2000")
      await expect(picked(page)).toContainText(", 208, 7)")
      await spot(page)
        .locator("xpath=../..")
        .evaluate((stage) => stage.scrollIntoView())
      const mark = await page.locator("[data-mark]").boundingBox()
      const stage = await spot(page).locator("xpath=../..").boundingBox()
      if (mark === null || stage === null) throw new Error("The image isn't there.")
      expect(mark.y).toBeGreaterThan(stage.y)
      expect(mark.y + mark.height).toBeLessThan(stage.y + stage.height)
      await page.mouse.click(mark.x + mark.width / 2, mark.y + mark.height / 2 + 24)
      await expect(field(page, "top")).toHaveValue(/^20(09|10|11)$/)
      await expectAccessible()
    })
  })

  context("when a finger moves over a long image", () => {
    it("scrolls it, and picks nothing until it taps", async ({ page }, info) => {
      it.skip(info.project.name !== "mobile", "Playwright can only move a finger in Chromium.")
      await openTool(page, "/image-color-picker")
      const at = (x: number, y: number) => [x, y % 256, y >> 8, 255] as const
      await open(page, pngOf("page.png", { width: 100, height: 3000, at }))
      const stage = spot(page).locator("xpath=../..")
      await stage.evaluate((element) => element.scrollIntoView({ block: "center" }))
      const box = await stage.boundingBox()
      if (box === null) throw new Error("The image isn't there.")
      const [x, y] = [box.x + 120, box.y + box.height / 2]
      const before = await field(page, "top").inputValue()
      const start = await stage.evaluate((element) => element.scrollTop)
      const session = await page.context().newCDPSession(page)
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", up?: number) =>
        session.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: up === undefined ? [] : [{ x, y: y - up }],
        })
      await touch("touchStart", 0)
      // oxlint-disable-next-line no-await-in-loop
      for (let up = 10; up <= 120; up += 10) await touch("touchMove", up)
      await touch("touchEnd")
      await expect
        .poll(() => stage.evaluate((element) => element.scrollTop))
        .toBeGreaterThan(start + 50)
      expect(await field(page, "top").inputValue()).toBe(before)
      // A tap while the image still glides only stops it.
      await expect(async () => {
        await page.touchscreen.tap(x, y)
        await expect(field(page, "top")).not.toHaveValue(before, { timeout: 300 })
      }).toPass()
    })
  })

  context("when a person has no arrow keys", () => {
    it("has buttons for them", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      const steps = page.getByRole("group", { name: "Move by one pixel" })
      if (await page.evaluate(() => matchMedia("(hover: none)").matches)) {
        await field(page, "left").fill("299")
        await field(page, "top").fill("49")
        await steps.getByRole("button", { name: "Right" }).click()
        await steps.getByRole("button", { name: "Down" }).click()
        await expect(picked(page)).toContainText("#ff0000")
        await expect(page.getByText("Arrow keys move")).toBeHidden()
      } else {
        await expect(steps).toBeHidden()
        await expect(page.getByText("Arrow keys move")).toBeVisible()
      }
    })
  })

  context("when a person has the letters twice as large", () => {
    it("still shows whole codes, on a narrow screen", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 })
      await openTool(page, "/image-color-picker")
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%"
      })
      await open(page, await flag(page))
      const before = await dropOf(page)
      await field(page, "top").fill("190")
      await expect(picked(page)).toContainText("rgba(0, 0, 255, 0.4)")
      expect(await dropOf(page)).toBeCloseTo(before)
      expect(await overflow(page)).toBe(0)
      const code = await picked(page).getByText("rgba(0, 0, 255, 0.4)").boundingBox()
      const copy = await button(page, "Copy HSL").boundingBox()
      expect(code?.width).toBeGreaterThan(200)
      expect((code?.y ?? 0) + (code?.height ?? 0)).toBeLessThanOrEqual(copy?.y ?? 0)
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

    it("hears a color once the mark rests, also after typing a place", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await field(page, "top").fill("50")
      await listen(page)
      await field(page, "left").fill("290")
      await expect.poll(() => heard(page)).toEqual(["#ff8000, 290 from the left, 50 from the top"])
      await spot(page).focus()
      for (let count = 0; count < 10; count += 1)
        // oxlint-disable-next-line no-await-in-loop
        await page.keyboard.press("ArrowRight")
      await expect
        .poll(async () => (await heard(page)).at(-1))
        .toBe("#ff0000, 300 from the left, 50 from the top")
      expect(await heard(page)).toHaveLength(2)
    })

    it("leaves the arrows to the browser when Alt is held", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      const isFree = (altKey: boolean) =>
        spot(page).evaluate(
          (element, alt) =>
            element.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "ArrowLeft",
                altKey: alt,
                bubbles: true,
                cancelable: true,
              }),
            ),
          altKey,
        )
      expect([await isFree(true), await isFree(false)]).toEqual([true, false])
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
      const before = await dropOf(page)
      await field(page, "top").fill("190")
      await expect(picked(page)).toContainText("#0000ff66")
      await expect(picked(page)).toContainText("rgba(0, 0, 255, 0.4)")
      expect(await dropOf(page)).toBeCloseTo(before)
    })
  })

  context("when a person wants the main colors", () => {
    it("lists them, and goes to the one they choose", anyScreen, async ({ page }) => {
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

  context("when the main colors are close to each other, or partly see-through", () => {
    it("lists each as it is", anyScreen, async ({ page }) => {
      await openTool(page, "/image-color-picker")
      const cards = [
        [253, 226, 226, 255],
        [224, 242, 254, 255],
        [37, 99, 235, 200],
      ] as const
      const at = (x: number) => cards[Math.floor(x / 100)] ?? cards[0]
      await open(page, pngOf("cards.png", { width: 300, height: 200, at }))
      const list = page.getByRole("region", { name: "Main colors" })
      await expect(list.getByRole("listitem")).toHaveCount(3)
      await expect(list).toContainText("#fde2e2")
      await expect(list).toContainText("#e0f2fe")
      const clear = list.getByRole("listitem").filter({ hasText: /c8$/ })
      const code = await clear.innerText()
      await clear.getByRole("button").click()
      await expect(picked(page)).toContainText(code)
    })
  })

  context("when an image says which colors it has", anyScreen, () => {
    const at = () => [200, 16, 46, 255] as const
    const red = { width: 40, height: 30, at }

    it("gives them in sRGB", async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, pngOf("usual.png", { ...red, colors: "sRGB" }))
      await expect(picked(page)).toContainText("#c8102e")
      const wide = { ...red, at: () => [120, 160, 80, 255] as const, colors: displayP3() }
      await open(page, pngOf("wide.png", wide))
      await expect(page.getByText("wide.png")).toBeVisible()
      // The same green in sRGB has less red and blue.
      await expect(picked(page)).toContainText(/rgb\(10[789], 16[012], 6[678]\)/)
      await expect(page.getByText("fits the colors of this image")).toHaveCount(0)
    })

    it("gives them in Firefox too if the screen has a profile, or says that it can't", async ({
      baseURL,
      browserName,
      playwright,
    }, info) => {
      it.skip(browserName !== "firefox", "Only Firefox fits pictures to the screen.")
      const profile = info.outputPath("screen.icc")
      await writeFile(profile, displayP3())
      for (const mode of [1, 2]) {
        /* oxlint-disable no-await-in-loop */
        const browser = await playwright.firefox.launch({
          firefoxUserPrefs: {
            "gfx.color_management.mode": mode,
            "gfx.color_management.display_profile": profile,
          },
        })
        const page = await browser.newPage({ baseURL: baseURL ?? "" })
        await openTool(page, "/image-color-picker")
        await open(page, pngOf("usual.png", { ...red, colors: "sRGB" }))
        await expect(picked(page)).toContainText("#c8102e")
        await expect(page.getByText("fits the colors of this image")).toHaveCount(0)
        await open(page, pngOf("wide.png", { ...red, colors: displayP3() }))
        await expect(page.getByText("wide.png")).toBeVisible()
        await expect(picked(page)).toContainText(/rgb\(219, 0, 3[678]\)/)
        // A PNG can also say no more than how bright its numbers are.
        await open(page, pngOf("bright.png", { ...red, colors: 1 }))
        await expect(page.getByText("bright.png")).toBeVisible()
        await expect(picked(page)).toContainText("rgb(228, 72, 117)")
        await expect(page.getByText("fits the colors of this image")).toHaveCount(0)
        await open(page, pngOf("scan.png", { ...red, colors: withTables() }))
        await expect(page.getByText("so the codes may be a little off")).toBeVisible()
        await browser.close()
        /* oxlint-enable no-await-in-loop */
      }
    })
  })

  context("when a person copies a code", () => {
    it("puts it on the clipboard, and says so", anyScreen, async ({ page }) => {
      await watchClipboard(page, true)
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await button(page, "Copy RGB").click()
      await expect(page.getByText("Copied rgb(0, 101, 95)")).toBeAttached()
      await expect(button(page, "Copied RGB")).toHaveText("Copied")
      expect(await page.evaluate(() => Reflect.get(globalThis, "texts"))).toEqual([
        "rgb(0, 101, 95)",
      ])
      await listen(page)
      await button(page, "Copied RGB").click()
      await expect.poll(() => heard(page)).toContain("Copied rgb(0, 101, 95)")
      // By then, the clipboard may hold something else.
      await expect(button(page, "Copy RGB")).toHaveText("Copy")
      await button(page, "Copy RGB").click()
      await expect(button(page, "Copied RGB")).toBeVisible()
      // Another color hasn't been copied yet.
      await field(page, "left").fill("390")
      await expect(button(page, "Copy RGB")).toHaveText("Copy")
    })

    it("says so when the browser doesn't allow it", anyScreen, async ({ page }) => {
      await watchClipboard(page, false)
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      await button(page, "Copy HEX").click()
      await expect(picked(page)).toContainText("The browser didn't allow copying.")
    })
  })

  context("when a photo was taken with the phone on its side", () => {
    it("finds each pixel where it is shown", anyScreen, async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, turnedPng(await flag(page)))
      await expect(page.getByText("200 × 400 pixels")).toBeVisible()
      // What was 50 from the top is now as far from the right.
      await field(page, "left").fill("149")
      await field(page, "top").fill("300")
      await expect(picked(page)).toContainText("#ff0000")
      await field(page, "top").fill("219")
      await expect(picked(page)).toContainText(green)
      await field(page, "top").fill("220")
      await expect(picked(page)).toContainText(orange)
    })

    it("reads it the way it is shown", anyScreen, async ({ page }) => {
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
    it("says why, and takes the next one", anyScreen, async ({ page }) => {
      await openTool(page, "/image-color-picker")
      const good = await flag(page)
      await add(page, { ...good, name: "cut.png", buffer: good.buffer.subarray(0, 60) })
      await expect(page.getByText("cut.png is damaged, or too big for this device.")).toBeVisible()
      await open(page, good)
      await expect(page.getByText("cut.png is damaged")).toHaveCount(0)
    })

    it("names the tool for a HEIC photo, and keeps the image", anyScreen, async ({ page }) => {
      await openTool(page, "/image-color-picker")
      await open(page, await flag(page))
      const advice = page.getByText("Turn it into a JPG with HEIC to JPG first.")
      await add(page, { name: "IMG_1.HEIC", mimeType: "image/heic", buffer: Buffer.from("photo") })
      await expect(advice).toBeVisible()
      await expect(picked(page)).toContainText(green)
      const content = Buffer.from("\0\0\0\u0018ftypheic\0\0\0\0")
      await add(page, { name: "renamed.jpg", mimeType: "image/jpeg", buffer: content })
      await expect(page.getByText("renamed.jpg is a HEIC photo.")).toBeVisible()
    })
  })

  context("when images of different formats are opened, and different colors picked", () => {
    it("asks the server for the same, in the same order", anyScreen, async ({ page }) => {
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
