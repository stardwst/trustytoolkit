import { writeFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { decode, type Seen } from "../../tools/gif-maker/src/gif/decode.fixture.ts"
import {
  add,
  button,
  download,
  draw,
  expectNothingSent,
  fromPhone,
  place,
  type Upload,
} from "./images.ts"
import { displayP3, pngOf } from "./png.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

type Color = readonly [number, number, number, number]

const red = [200, 16, 46, 255] as const
const blue = [20, 60, 180, 255] as const
const green = [0, 120, 70, 255] as const
const white = [255, 255, 255, 255] as const
const none = [0, 0, 0, 0] as const

const plain = (name: string, color: Color, width = 60, height = 40): Upload =>
  pngOf(name, { width, height, at: () => color })

const open = async (page: Page, ...files: Upload[]) => {
  await openTool(page, "/gif-maker")
  await add(page, ...files)
}

const create = async (page: Page): Promise<{ file: Upload; seen: Seen }> => {
  await button(page, "Create GIF").click()
  const file = await download(page)
  return { file, seen: decode(file.buffer) }
}

const choose = (page: Page, name: string) => page.getByText(name, { exact: true }).click()
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true })

/** The color of a picture of the GIF at a place given in pixels. */
const colorAt = ({ frames, width }: Seen, index: number, left: number, top: number): number[] => {
  const start = (top * width + left) * 4
  return [...(frames[index]?.pixels.subarray(start, start + 4) ?? [])]
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

describe("GIF Maker", () => {
  context("when a person adds pictures", () => {
    it("shows them one after another, by name and with their own colors", async ({
      page,
      expectAccessible,
    }) => {
      await openTool(page, "/gif-maker")
      await expectNothingSent(page, async () => {
        await add(page, plain("a-10.png", green), plain("a-9.png", blue), plain("a-1.png", red))
        await expect(page.getByText("The GIF will have about")).toContainText("take 1.5 seconds")
        await expectAccessible()
        const { file, seen } = await create(page)
        expect(file.name).toBe("animation.gif")
        expect(seen).toMatchObject({ width: 60, height: 40, repeats: 0 })
        expect(seen.frames.map(({ time }) => time)).toEqual([50, 50, 50])
        const colors = [0, 1, 2].map((index) => colorAt(seen, index, 30, 20))
        expect(colors).toEqual([red, blue, green])
      })
      await expect(page.getByText("Your GIF is ready:")).toContainText("60 × 40 pixels")
      await expect(page.getByRole("link", { name: "Download" })).toBeFocused()
      await expectAccessible()
    })

    it(
      "comes to rest on the last picture in this browser if it runs once",
      anyScreen,
      async ({ page }) => {
        await open(page, plain("1.png", red), plain("2.png", blue), plain("3.png", green))
        await choose(page, "Set number")
        await field(page, "Times it runs").fill("1")
        await field(page, "Seconds per picture").fill("0.1")
        const { seen } = await create(page)
        expect(seen.repeats).toBeUndefined()
        const picture = page.getByRole("img", { name: "Your GIF" })
        await expect(picture).toBeVisible()
        const middle = async () => {
          const shot = await picture.screenshot()
          return page.evaluate(async (text) => {
            const bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0))
            const bitmap = await createImageBitmap(new Blob([bytes]))
            const brush = new OffscreenCanvas(1, 1).getContext("2d")!
            brush.drawImage(bitmap, -Math.floor(bitmap.width / 2), -Math.floor(bitmap.height / 2))
            return [...brush.getImageData(0, 0, 1, 1).data].map((value) => Math.round(value / 10))
          }, shot.toString("base64"))
        }
        await expect.poll(middle).toEqual([0, 12, 7, 26])
      },
    )
  })

  context("when a person only has a keyboard", () => {
    it("lets them change the order and the time of each picture", anyScreen, async ({ page }) => {
      await open(page, plain("1.png", red), plain("2.png", blue))
      await button(page, "Move 2.png up").press("Enter")
      await expect(page.getByText("2.png is now number 1 of 2.")).toBeAttached()
      await expect(button(page, "Move 2.png down")).toBeFocused()
      await page.getByRole("radio", { name: "The same for all" }).press("ArrowRight")
      await field(page, "Seconds for 1.png").fill("2,5")
      await field(page, "Seconds for 2.png").fill("0.02")
      const { seen } = await create(page)
      expect(seen.frames.map(({ time }) => time)).toEqual([2, 250])
      expect(colorAt(seen, 0, 5, 5)).toEqual([...blue])
    })
  })

  context("when something is typed that can't be used", () => {
    it("says what can, and waits", async ({ page, expectAccessible }) => {
      await open(page, plain("1.png", red), plain("2.png", blue))
      await expect(button(page, "Create GIF")).toBeEnabled()
      await field(page, "Seconds per picture").fill("0.01")
      await expect(page.getByText("Enter 0.02 to 600 seconds.")).toBeVisible()
      await expect(button(page, "Create GIF")).toBeDisabled()
      await field(page, "Seconds per picture").fill("1")
      await field(page, "Width").fill("5000")
      await expect(page.getByText("Enter a whole number from 1 to 4,096.")).toBeVisible()
      await expect(button(page, "Create GIF")).toBeDisabled()
      await expectAccessible()
      await field(page, "Width").fill("4096")
      await expect(page.getByText("That is too much for a GIF with 2 pictures.")).toContainText(
        "Make it 3528 × 2352 pixels or smaller",
      )
      // What the page names can be typed.
      await field(page, "Height").fill("2352")
      await expect(button(page, "Create GIF")).toBeEnabled()
      await field(page, "Width").fill("30")
      await expect(field(page, "Height")).toHaveValue("20")
      const { seen } = await create(page)
      expect(seen).toMatchObject({ width: 30, height: 20 })
    })

    it("needs a second picture", anyScreen, async ({ page }) => {
      await open(page, plain("1.png", red))
      await expect(page.getByText("Add at least two pictures.")).toBeVisible()
      await expect(button(page, "Create GIF")).toBeDisabled()
    })
  })

  context("when photos have the usual shape of a phone's screen", () => {
    it("fills the GIF with them, without a line of the background", anyScreen, async ({ page }) => {
      const dark = [10, 10, 14, 255] as const
      await open(page, plain("1.png", dark, 1125, 2436), plain("2.png", blue, 1125, 2436))
      await expect(button(page, "Create GIF")).toBeEnabled()
      await expect(page.getByText("Pictures of another shape")).toHaveCount(0)
      const { seen } = await create(page)
      expect(seen).toMatchObject({ width: 369, height: 800 })
      const colors = new Set(new Uint32Array(seen.frames[0]!.pixels.slice().buffer))
      expect([...colors]).toEqual([0xff0e0a0a])
    })
  })

  context("when there are many pictures", () => {
    it("says that the size is only a guess", anyScreen, async ({ page }) => {
      const pictures = Array.from({ length: 16 }, (_, index) =>
        plain(`${index}.png`, [index * 15, 60, 90, 255], 30 + (index % 3), 20),
      )
      await open(page, ...pictures)
      await expect(page.getByText("The GIF will take 8 seconds and have roughly")).toContainText(
        "can be off by half or more",
      )
    })
  })

  context("when a picture has another shape", () => {
    it(
      "shows it whole on a color, or fills the GIF, and never stretches it",
      anyScreen,
      async ({ page }) => {
        await open(page, plain("1.png", red), plain("2.png", blue, 40, 40))
        await expect(page.getByText("Pictures of another shape")).toBeVisible()
        const whole = await create(page)
        expect([5, 12, 30, 52].map((left) => colorAt(whole.seen, 1, left, 20))).toEqual([
          white,
          blue,
          blue,
          white,
        ])
        await choose(page, "Fill the GIF")
        await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
        await expect(page.getByText("Background", { exact: true })).toHaveCount(0)
        await expect(page.getByText("so they get blurry")).toBeVisible()
        const filled = await create(page)
        expect([0, 59].map((left) => colorAt(filled.seen, 1, left, 20))).toEqual([
          [...blue],
          [...blue],
        ])
      },
    )
  })

  context("when pictures are see-through", () => {
    const ball = (name: string, center: number): Upload =>
      pngOf(name, {
        width: 60,
        height: 40,
        at: (left, top) => {
          const far = Math.hypot(left - center, top - 20)
          return far < 8 ? red : far < 11 ? [200, 16, 46, 60] : none
        },
      })

    it(
      "keeps nothing of the picture before, and says what happens to soft edges",
      anyScreen,
      async ({ page }) => {
        await open(page, ball("1.png", 15), ball("2.png", 45))
        await expect(page.getByText("A GIF has nothing half see-through")).toBeVisible()
        await choose(page, "See-through")
        const { seen } = await create(page)
        expect([15, 24, 45].map((left) => colorAt(seen, 1, left, 20))).toEqual([
          [...none],
          [...none],
          [...red],
        ])
        expect(colorAt(seen, 0, 24, 20)).toEqual([...none])
      },
    )
  })

  context("when a photo comes from a phone", () => {
    it("is upright, and keeps the place to itself", anyScreen, async ({ page }) => {
      await openTool(page, "/gif-maker")
      const photo = await draw(page, "1.jpg", { width: 60, height: 40 })
      const [turned, still] = [fromPhone(photo), { ...fromPhone(photo), name: "2.jpg" }]
      expect(turned.buffer.toString("latin1")).toContain(place)
      await add(page, turned, still)
      const { file, seen } = await create(page)
      expect(seen).toMatchObject({ width: 40, height: 60 })
      // The light half of the photo is on the right once it is upright.
      expect(colorAt(seen, 0, 32, 30)[1]).toBeGreaterThan(colorAt(seen, 0, 8, 30)[1]! + 90)
      expect(file.buffer.toString("latin1")).not.toContain("Exif")
      expect(file.buffer.toString("latin1")).not.toContain(place)
      expect(new Set(seen.extensions)).toEqual(new Set([0xff, 0xf9]))
    })
  })

  context("when a file can't be used", () => {
    it("names it and the reason, and goes on with the others", anyScreen, async ({ page }) => {
      const broken = plain("broken.png", red)
      broken.buffer = broken.buffer.subarray(0, 60)
      await open(page, plain("1.png", red), broken)
      await expect(page.getByText("broken.png is damaged, or too big")).toBeVisible()
      await expect(page.getByText("1 picture", { exact: true })).toBeVisible()
      await add(page, { name: "a.heic", mimeType: "image/heic", buffer: Buffer.from("a") })
      await expect(page.getByText("a.heic is a HEIC photo.")).toContainText(
        "with HEIC to JPG first",
      )
    })
  })

  context("when it takes long", () => {
    it("can be stopped, and made again", anyScreen, async ({ page, expectAccessible }) => {
      await openTool(page, "/gif-maker")
      const names = Array.from({ length: 12 }, (_, index) => `${index}.jpg`)
      const size = { width: 1600, height: 1200 }
      const photo = await draw(page, "photo.jpg", size)
      await add(page, ...names.map((name) => Object.assign({}, photo, { name })))
      await field(page, "Width").fill("1600")
      await button(page, "Create GIF").click()
      await expect(page.getByRole("progressbar", { name: "Creating the GIF" })).toBeVisible()
      await expect(button(page, "Stop")).toBeFocused()
      await expectAccessible()
      await button(page, "Stop").press("Enter")
      await expect(page.getByRole("progressbar")).toHaveCount(0)
      await expect(button(page, "Create GIF")).toBeFocused()
      await field(page, "Width").fill("80")
      const { seen } = await create(page)
      expect(seen.frames).toHaveLength(12)
    })
  })

  context("when colors are missing", () => {
    it(
      "says that there are at most 255, and what dots cost, before the GIF is made",
      anyScreen,
      async ({ page }) => {
        const shades = (name: string, blueness: number) =>
          pngOf(name, {
            width: 120,
            height: 90,
            at: (left, top) => [left * 2, top * 2, blueness, 255],
          })
        await open(page, shades("1.png", 40), shades("2.png", 200))
        await expect(page.getByText("Each picture gets at most 255 colors")).toContainText(
          /Here, they make the GIF about \d+% larger\./,
        )
        const less = await create(page)
        await choose(page, "Smooth out colors with fine dots")
        const more = await create(page)
        expect(more.file.buffer.length).toBeGreaterThan(less.file.buffer.length)
      },
    )
  })

  context("when a person wants less motion", () => {
    it("doesn't play by itself", anyScreen, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" })
      await open(page, plain("1.png", red), plain("2.png", blue))
      await button(page, "Create GIF").click()
      await expect(button(page, "Play")).toBeVisible()
      const still = await page.getByRole("img", { name: "Your GIF" }).getAttribute("src")
      await button(page, "Play").click()
      await expect(button(page, "Stop playing")).toBeVisible()
      const moving = await page.getByRole("img", { name: "Your GIF" }).getAttribute("src")
      expect(moving).not.toBe(still)
    })
  })

  context("when the pictures are others", () => {
    it("asks the server for the same", anyScreen, async ({ browser, baseURL }) => {
      const askedFor = async (use: (page: Page) => Promise<void>): Promise<string[]> => {
        const visit = await browser.newContext({ baseURL: baseURL ?? "" })
        const asked: string[] = []
        visit.on("request", (request) => {
          const { protocol, pathname } = new URL(request.url())
          if (protocol.startsWith("http")) asked.push(pathname)
        })
        const page = await visit.newPage()
        await use(page)
        await visit.close()
        return [...new Set(asked)].toSorted()
      }
      const few = await askedFor(async (page) => {
        await open(page, plain("1.png", red), plain("2.png", blue))
        await create(page)
      })
      const many = await askedFor(async (page) => {
        await openTool(page, "/gif-maker")
        const photo = await draw(page, "1.jpg", { width: 300, height: 200 })
        const logo = await draw(page, "2.webp", { width: 90, height: 90, look: "logo" })
        await add(page, photo, logo, plain("3.png", green))
        await choose(page, "Smooth out colors with fine dots")
        await create(page)
      })
      expect(many).toEqual(few)
    })
  })

  context("when the screen has a color profile in Firefox", () => {
    it(
      "keeps the picture's own colors, or says that it can't",
      anyScreen,
      async ({ baseURL, browserName, playwright }, info) => {
        it.skip(browserName !== "firefox", "Only Firefox fits pictures to the screen.")
        const profile = info.outputPath("screen.icc")
        await writeFile(profile, displayP3())
        const browser = await playwright.firefox.launch({
          firefoxUserPrefs: {
            "gfx.color_management.mode": 2,
            "gfx.color_management.display_profile": profile,
          },
        })
        const page = await browser.newPage({ baseURL: baseURL ?? "" })
        const tagged = (name: string, colors: Buffer | "sRGB") =>
          pngOf(name, { width: 60, height: 40, at: () => red, colors })
        await open(page, tagged("1.png", "sRGB"), tagged("2.png", "sRGB"))
        const { seen } = await create(page)
        expect(colorAt(seen, 1, 30, 20)).toEqual([...red])
        await expect(page.getByText("fits the colors of some")).toHaveCount(0)
        await add(page, tagged("3.png", displayP3()))
        await expect(page.getByText("fits the colors of some of these pictures")).toBeVisible()
        await browser.close()
      },
    )
  })

  context("when there is little room", () => {
    it(
      "fits a narrow screen, large text, and a page that runs from right to left",
      anyScreen,
      async ({ page, expectAccessible }) => {
        await page.setViewportSize({ width: 320, height: 700 })
        await open(
          page,
          plain("1.png", red),
          plain("a-rather-long-name-of-a-file.png", blue, 40, 40),
        )
        await choose(page, "Each its own")
        await choose(page, "Set number")
        await create(page)
        expect(await overflow(page)).toBe(0)
        await expectAccessible()
        await page.evaluate(() => {
          document.documentElement.dir = "rtl"
        })
        expect(await overflow(page)).toBe(0)
        await page.setViewportSize({ width: 390, height: 900 })
        await page.evaluate(() => {
          document.documentElement.dir = "ltr"
          document.documentElement.style.fontSize = "200%"
        })
        expect(await overflow(page)).toBe(0)
      },
    )
  })
})
