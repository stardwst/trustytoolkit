import type { Locator, Page } from "@playwright/test"

import {
  add,
  bright,
  broken,
  button,
  download,
  draw,
  expectNothingSent,
  expectSamePicture,
  expectVeilNotice,
  fromPhone,
  look,
  owner,
  place,
  seeThroughWebp,
  telling,
  turnedPng,
  turnedWebp,
  type Upload,
} from "./images.ts"
import { settled } from "./pointer.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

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
  // The one before stays on the page, frame and numbers included, until this one can be shown.
  await expect(page.getByRole("img", { name: `The image ${file.name}` })).toBeVisible()
  await expect(frame(page)).toBeVisible()
}

/** Resolves once the page shows what the last move of a pointer did. It does so in a task of its own. */
const settled = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve))
    const { port1, port2 } = new MessageChannel()
    await new Promise((resolve) => {
      port1.addEventListener("message", resolve)
      port1.start()
      port2.postMessage(undefined)
    })
  })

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
  await settled(page)
}

/** A picture without loss whose pixels all differ, as each says where it is. */
const numbered = async (page: Page, width: number, height: number): Promise<Upload> => {
  const text = await page.evaluate(
    async (size) => {
      const canvas = new OffscreenCanvas(size.width, size.height)
      const image = new ImageData(size.width, size.height)
      for (let index = 0; index < size.width * size.height; index += 1) {
        const [x, y] = [index % size.width, Math.floor(index / size.width)]
        image.data.set([x & 255, y & 255, (x >> 8) * 16 + (y >> 8), 255], index * 4)
      }
      canvas.getContext("2d")!.putImageData(image, 0, 0)
      const bytes = await (await canvas.convertToBlob()).arrayBuffer()
      return Array.from(new Uint8Array(bytes), (byte) => String.fromCharCode(byte)).join("")
    },
    { width, height },
  )
  return { name: "numbered.png", mimeType: "image/png", buffer: Buffer.from(text, "latin1") }
}

/** Where the first pixel of a part comes from, and how many others don't fit that. */
const originOf = (page: Page, { buffer }: Upload) =>
  page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
    const { width, height } = bitmap
    const brush = new OffscreenCanvas(width, height).getContext("2d")!
    brush.drawImage(bitmap, 0, 0)
    const { data } = brush.getImageData(0, 0, width, height)
    const placeOf = (index: number) => {
      const [red = 0, green = 0, blue = 0] = data.subarray(index * 4)
      return [red + (blue >> 4) * 256, green + (blue & 15) * 256] as const
    }
    const [left, top] = placeOf(0)
    let strays = 0
    for (let index = 0; index < width * height; index += 1) {
      const [x, y] = placeOf(index)
      if (x !== left + (index % width) || y !== top + Math.floor(index / width)) strays += 1
    }
    return { left, top, width, height, strays }
  }, Array.from(buffer))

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
        await expect(page.getByText("It is saved at quality 90 of 100.")).toBeVisible()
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

  context("when an image is saved without loss", () => {
    it("keeps exactly the pixels in the frame", anyScreen, async ({ page }) => {
      await open(page, await numbered(page, 700, 520))
      await field(page, "Width").fill("301")
      await field(page, "Height").fill("263")
      await field(page, "From the left").fill("97")
      await field(page, "From the top").fill("111")
      await button(page, "Crop image").click()
      const part = await originOf(page, await download(page))
      expect(part).toEqual({ left: 97, top: 111, width: 301, height: 263, strays: 0 })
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

    it("lets go of it when the page missed the release, or a second finger comes", async ({
      page,
    }) => {
      await open(page, await draw(page, "a.png", { width: 300, height: 200 }))
      const start = await numbers(page)
      const finger = { pointerType: "touch", pointerId: 1, isPrimary: true, buttons: 1 }
      const send = async (type: string, x: number, more: Partial<typeof finger>) => {
        await frame(page).evaluate(
          (element, { type: name, ...init }) => {
            // Only a real pointer can be captured.
            element.setPointerCapture = () => {}
            element.dispatchEvent(new PointerEvent(name, { bubbles: true, ...init }))
          },
          { type, clientX: x, clientY: 0, ...finger, ...more },
        )
        await settled(page)
      }
      await send("pointerdown", 0, {})
      await send("pointermove", 10, {})
      const moved = await numbers(page)
      expect(moved).not.toEqual(start)
      await send("pointermove", 25, { buttons: 0 })
      await send("pointermove", 25, {})
      expect(await numbers(page)).toEqual(moved)

      await send("pointerdown", 0, {})
      await send("pointermove", 10, {})
      expect(await numbers(page)).not.toEqual(moved)
      await send("pointerdown", 80, { pointerId: 2, isPrimary: false })
      await send("pointermove", 25, {})
      expect(await numbers(page)).toEqual(moved)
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
      await expect(page.getByText("It can't go any further that way.")).toHaveCount(0)
      await edge(page, "Bottom edge").press("ArrowDown")
      await expect(page.getByText("It can't go any further that way.")).toBeAttached()
      await edge(page, "Top edge").press("PageDown")
      expect(await numbers(page)).toEqual([230, 171, 41, 29])

      await button(page, "Crop image").press("Enter")
      const link = page.getByRole("link", { name: "Download", exact: true })
      await expect(link).toBeFocused()
    })

    it("is taken to the result, also if that is there before the page is drawn again", async ({
      page,
    }) => {
      await page.addInitScript(() => {
        // Gives the last result again, and at once, for each part that is cropped after the first.
        let last: { output?: { blob?: Blob } } = {}
        window.Worker = class extends Worker {
          constructor(...given: ConstructorParameters<typeof Worker>) {
            super(...given)
            this.addEventListener("message", ({ data }) => {
              if (data.output?.blob) last = data
            })
          }

          override postMessage(message: { id: number; name?: string }) {
            if (message.name !== "crop" || last.output === undefined) super.postMessage(message)
            else {
              const data = { ...last, id: message.id }
              this.dispatchEvent(new MessageEvent("message", { data }))
            }
          }
        }
      })
      await openTool(page, "/crop-image")
      await open(page, await draw(page, "a.png", { width: 300, height: 200 }))
      await crop(page)
      const link = page.getByRole("link", { name: "Download", exact: true })
      await edge(page, "Left edge").press("ArrowRight")
      await expect(link).toHaveCount(0)
      await button(page, "Crop image").press("Enter")
      await expect(link).toBeFocused()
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
      await field(page, "Height").fill("50")
      await expect(page.getByText("Enter a whole number from 1 to 300.")).toBeVisible()
      expect(await numbers(page)).toEqual([301, 50, 30, 20])
      await expect(button(page, "Crop image")).toBeDisabled()
      await expectAccessible()
      await field(page, "Width").fill("300")
      await expect(page.getByText("Enter a whole number")).toHaveCount(0)
      await expect(button(page, "Crop image")).toBeEnabled()
    })
  })

  context("when all of an image is kept, and it says whose screen it was made on", () => {
    it("hands it back with the same picture, and without that", anyScreen, async ({ page }) => {
      const photo = await telling()
      await open(page, photo)
      await field(page, "From the left").fill("0")
      await field(page, "From the top").fill("0")
      await field(page, "Width").fill("48")
      await field(page, "Height").fill("32")
      await button(page, "Crop image").click()
      const result = await download(page)
      expect(photo.buffer.includes(owner)).toBe(true)
      expect(result.buffer.includes(owner)).toBe(false)
      await expectSamePicture(page, photo, result)
    })
  })

  context("when a photo had extra brightness for HDR screens", () => {
    it("says that it can look less bright on them now", anyScreen, async ({ page }) => {
      const notice = page.getByText("It can look less bright on those screens now.")
      await open(page, await telling())
      await crop(page)
      await expect(notice).toHaveCount(0)
      await open(page, await bright())
      await crop(page)
      await expect(notice).toBeVisible()
    })
  })

  context("when all of a damaged photo is kept", () => {
    it("says that it was saved anew", async ({ page, expectAccessible }) => {
      const notice = page.getByText("The file was damaged, so the picture was saved anew")
      const photo = await draw(page, "a.jpg", { width: 320, height: 200 })
      const keepAll = async (file: Upload) => {
        await open(page, file)
        for (const [name, value] of [
          ["From the left", "0"],
          ["From the top", "0"],
          ["Width", "320"],
          ["Height", "200"],
        ] as const) {
          // oxlint-disable-next-line no-await-in-loop
          await field(page, name).fill(value)
        }
        await field(page, "Height").press("Enter")
        expect(await numbers(page)).toEqual([320, 200, 0, 0])
        await crop(page)
      }
      await keepAll(photo)
      await expect(notice).toHaveCount(0)
      await keepAll({ ...broken(photo), name: "broken.jpg" })
      await expect(notice).toBeVisible()
      await expectAccessible()
    })
  })

  context("when all of a WebP with see-through parts is kept", () => {
    it("says that colors can still be under them", async ({ page, expectAccessible }) => {
      const logo = seeThroughWebp()
      const { width, height } = await look(page, logo)
      await open(page, logo)
      for (const [name, value] of [
        ["From the left", 0],
        ["From the top", 0],
        ["Width", width],
        ["Height", height],
      ] as const) {
        // oxlint-disable-next-line no-await-in-loop
        await field(page, name).fill(String(value))
      }
      await field(page, "Height").press("Enter")
      expect(await numbers(page)).toEqual([width, height, 0, 0])
      await crop(page)
      await expectVeilNotice(page)
      await expectAccessible()
    })
  })

  context("when an image is transparent", () => {
    it("stays that way, and keeps its colors", anyScreen, async ({ page }) => {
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
      it("shows it upright, and crops what the frame shows", anyScreen, async ({ page }) => {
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
    it("says why, and takes the next one", anyScreen, async ({ page }) => {
      const good = await draw(page, "good.png", { width: 40, height: 30 })
      await add(page, { ...good, name: "cut.png", buffer: good.buffer.subarray(0, 60) })
      await expect(page.getByText("cut.png is damaged, or too big for this device.")).toBeVisible()
      await open(page, good)
      await expect(page.getByText("cut.png is damaged")).toHaveCount(0)
    })

    it("keeps the image before it, and shows one reason at a time", anyScreen, async ({ page }) => {
      const good = await draw(page, "good.png", { width: 40, height: 30 })
      await open(page, good)
      await field(page, "Width").fill("21")
      await add(page, { ...good, name: "cut.png", buffer: good.buffer.subarray(0, 60) })
      await expect(page.getByText("cut.png is damaged")).toBeVisible()
      expect((await numbers(page))[0]).toBe(21)

      const heic = { name: "IMG_1.HEIC", mimeType: "image/heic", buffer: Buffer.from("photo") }
      await add(page, heic)
      await expect(page.getByText("Turn it into a JPG with HEIC to JPG first.")).toBeVisible()
      await expect(page.getByText("cut.png is damaged")).toHaveCount(0)
      const content = Buffer.from("\0\0\0\u0018ftypheic\0\0\0\0")
      await add(page, { name: "renamed.jpg", mimeType: "image/jpeg", buffer: content })
      await expect(page.getByText("renamed.jpg is a HEIC photo.")).toBeVisible()
      await expect(page.getByText("IMG_1.HEIC is")).toHaveCount(0)
      expect((await crop(page)).width).toBe(21)
    })
  })

  context("when a JPG has lost its end", () => {
    it("never turns black", anyScreen, async ({ page, browserName }) => {
      const photo = await draw(page, "a.jpg", { width: 300, height: 200 })
      await add(page, { ...photo, buffer: photo.buffer.subarray(0, -2) })
      if (browserName === "firefox") {
        // It shows what is there, which is all of it.
        expect((await crop(page)).at(0.5, 0.1)[1]).toBeGreaterThan(150)
      } else {
        await expect(page.getByText("a.jpg is damaged, or too big for this device.")).toBeVisible()
      }
    })
  })

  context("when images of different formats are cropped", () => {
    it("asks the server for the same, in the same order", anyScreen, async ({ page }) => {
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
