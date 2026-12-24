import { readFile } from "node:fs/promises"

import { BlendMode, PDFDocument, rgb } from "@cantoo/pdf-lib"
import type { Download, Page } from "@playwright/test"

import { button } from "./images.ts"
import { countColored, smallPrint } from "./pictures.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

/**
 * A page of one by one inch in four quarters. Above, solid red and half see-through blue. Below, green
 * that is mixed with what is behind it, and nothing.
 */
const logo = async (pages = 1) => {
  const doc = await PDFDocument.create()
  for (let index = 0; index < pages; index += 1) {
    const page = doc.addPage([72, 72])
    const size = { width: 36, height: 36 }
    page.drawRectangle({ x: 0, y: 36, ...size, color: rgb(1, 0, 0) })
    page.drawRectangle({ x: 36, y: 36, ...size, color: rgb(0, 0, 1), opacity: 0.5 })
    page.drawRectangle({ ...size, color: rgb(0, 1, 0), blendMode: BlendMode.Multiply })
  }
  const buffer = Buffer.from(await doc.save())
  return { name: "logo.pdf", mimeType: "application/pdf", buffer }
}

const add = async (page: Page, pages?: number) =>
  page.locator('input[type="file"]').setInputFiles([await logo(pages)])

const download = async (page: Page, link: string): Promise<Download> => {
  const started = page.waitForEvent("download")
  await page.getByRole("link", { name: link, exact: true }).click()
  return started
}

/** The names of a PNG's parts. Several in a row with the same name count as one. */
const partsOf = (png: Buffer): string[] => {
  const names: string[] = []
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    const name = png.toString("latin1", at + 4, at + 8)
    if (names.at(-1) !== name) names.push(name)
  }
  return names
}

/** The size of a downloaded image, and the color in the middle of each quarter. */
const look = async (page: Page, file: Download) => {
  const bytes = await readFile(await file.path())
  expect(bytes.subarray(1, 4).toString()).toBe("PNG")
  // The dots per inch are noted, and nothing that the browser wrote. Firefox would add a code.
  expect(partsOf(bytes)).toEqual(["IHDR", "pHYs", "IDAT", "IEND"])
  return page.evaluate(async (data) => {
    const response = await fetch(`data:image/png;base64,${data}`)
    const image = await createImageBitmap(await response.blob())
    const drawing = new OffscreenCanvas(image.width, image.height).getContext("2d")
    if (drawing === null) throw new Error("There is no canvas.")
    drawing.drawImage(image, 0, 0)
    const colors = [1, 3].flatMap((row) =>
      [1, 3].map((column) => {
        const [x, y] = [(image.width * column) / 4, (image.height * row) / 4]
        return Array.from(drawing.getImageData(x, y, 1, 1).data)
      }),
    )
    return { width: image.width, height: image.height, colors }
  }, bytes.toString("base64"))
}

/** Half of something is rounded differently from browser to browser. */
const expectColors = (found: number[][], expected: number[][]) =>
  found.forEach((color, quarter) =>
    color.forEach((value, channel) => {
      const wanted = expected[quarter]?.[channel] ?? -9
      expect(Math.abs(value - wanted), `quarter ${quarter}: ${color}`).toBeLessThan(3)
    }),
  )

describe("PDF to PNG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/pdf-to-png")
  })

  context("when nothing else is picked", () => {
    it("draws the page on white", async ({ page, expectAccessible }) => {
      await add(page)
      await expect(page.getByText("1 page", { exact: true })).toBeVisible()
      await expectAccessible()
      await button(page, "Convert to PNG").click()
      const file = await download(page, "Download")
      expect(file.suggestedFilename()).toBe("logo.png")
      const { width, height, colors } = await look(page, file)
      expect([width, height]).toEqual([150, 150])
      expectColors(colors, [
        [255, 0, 0, 255],
        [127, 127, 255, 255],
        [0, 255, 0, 255],
        [255, 255, 255, 255],
      ])
    })
  })

  context("when a transparent background is picked", anyScreen, () => {
    it("leaves out what the page doesn't draw", async ({ page, expectAccessible }) => {
      await add(page, 2)
      await page.getByText("Transparent", { exact: true }).click()
      await page.getByText("Large", { exact: true }).click()
      await button(page, "Convert to PNG").click()
      await expect(page.getByText("Your 2 images are ready.")).toBeVisible()
      await expectAccessible()
      const file = await download(page, "Download page 2")
      expect(file.suggestedFilename()).toBe("logo-2.png")
      const { width, height, colors } = await look(page, file)
      expect([width, height]).toEqual([300, 300])
      expectColors(colors, [
        [255, 0, 0, 255],
        [0, 0, 255, 127],
        [0, 255, 0, 255],
        [0, 0, 0, 0],
      ])
      expect((await download(page, "Download all (ZIP)")).suggestedFilename()).toBe("logo.zip")
    })
  })

  context("when somebody picks a background while the file is still being looked at", () => {
    it("doesn't move it away from them", async ({ page }) => {
      // The answer about the file waits until the button of the mouse is down.
      await page.addInitScript(() => {
        const listen = Worker.prototype.addEventListener
        const pressed = new Promise((resolve) => {
          addEventListener("mousedown", resolve, { capture: true, once: true })
        })
        Worker.prototype.addEventListener = function (
          type: string,
          listener: EventListenerOrEventListenerObject,
          options?: boolean | AddEventListenerOptions,
        ) {
          const later = async (event: Event) => {
            await pressed
            if (typeof listener === "function") listener.call(this, event)
          }
          listen.call(this, type, type === "message" ? later : listener, options)
        }
      })
      await openTool(page, "/pdf-to-png")
      await add(page)
      const choice = page.getByText("Transparent", { exact: true })
      await choice.hover()
      await page.mouse.down()
      await expect(page.getByText("1 page", { exact: true })).toBeVisible()
      await page.mouse.up()
      await expect(page.getByRole("radio", { name: "Transparent" })).toBeChecked()
    })
  })

  context("when the background changes afterwards", anyScreen, () => {
    it("takes the outdated images away", async ({ page }) => {
      await add(page)
      await button(page, "Convert to PNG").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()
      await page.getByText("Transparent", { exact: true }).click()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await expect(button(page, "Convert to PNG")).toBeEnabled()
    })
  })

  context("when somebody looks at the images closely", anyScreen, () => {
    it("has no color at the edges of black letters", async ({ page }) => {
      await page.locator('input[type="file"]').setInputFiles([await smallPrint()])
      await button(page, "Convert to PNG").click()
      const saved = await readFile(await (await download(page, "Download")).path())
      const { colored, dark } = await countColored(page, saved, "image/png")
      expect(dark).toBeGreaterThan(1000)
      expect(colored).toBe(0)
    })
  })
})
