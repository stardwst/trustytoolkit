import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import type { Page } from "@playwright/test"
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader"

import { button } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"
import { secrets, tracesOf } from "./typing.ts"

const area = (page: Page) => page.getByRole("textbox", { name: "Link or text" })
const code = (page: Page) => page.getByRole("img", { name: "QR code of your text" })

/** What another program reads in a picture. */
const read = async (picture: Buffer) => {
  const wasm = createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm")
  const { buffer: wasmBinary } = Uint8Array.from(await readFile(wasm))
  prepareZXingModule({ overrides: { wasmBinary } })
  const [found] = await readBarcodes(Uint8Array.from(picture), { formats: ["QRCode"] })
  return { text: found?.text, level: found?.ecLevel }
}

const download = async (page: Page, name: "PNG" | "SVG") => {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, `Download ${name}`).click(),
  ])
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) }
}

const pick = async (page: Page, label: string, option: string) => {
  await page.getByRole("combobox", { name: label }).click()
  await page.getByRole("option", { name: option }).click()
}

const sizeOf = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

describe("QR Code Generator", () => {
  context("when a person types a link", () => {
    it("shows a code that scans, and saves the same one", async ({ page, expectAccessible }) => {
      const link = "https://example.com/menu?table=12"
      await openTool(page, "/qr-code-generator")
      await expect(page.getByText("Your code appears here as you type.")).toBeVisible()
      await expect(button(page, "Download PNG")).toBeDisabled()
      await expectAccessible()

      await area(page).pressSequentially(link)
      await expect(
        page.locator("p", { hasText: "In print, make it at least 2 cm (0.8 in) wide." }),
      ).toBeVisible()
      await expectAccessible()
      expect(await read(await code(page).screenshot())).toEqual({ text: link, level: "M" })

      const png = await download(page, "PNG")
      expect(png.name).toBe("qr-code.png")
      expect(sizeOf(png.content)).toEqual([1024, 1024])
      expect(await read(png.content)).toEqual({ text: link, level: "M" })

      const svg = await download(page, "SVG")
      expect(svg.name).toBe("qr-code.svg")
      expect(svg.content.toString()).not.toContain("menu")
      const sheet = await page.context().newPage()
      await sheet.setContent(svg.content.toString())
      expect(await read(await sheet.locator("svg").screenshot())).toMatchObject({ text: link })
    })
  })

  context("when a person picks another level and size", () => {
    it("makes the code with them", anyScreen, async ({ page }) => {
      await openTool(page, "/qr-code-generator")
      await area(page).fill("Zażółć gęślą jaźń 你好 🎉")
      await pick(page, "Error correction", "Highest (30%)")
      await pick(page, "PNG size", "Large, 2,048 pixels")
      const { content } = await download(page, "PNG")
      expect(sizeOf(content)).toEqual([2048, 2048])
      expect(await read(content)).toEqual({ text: "Zażółć gęślą jaźń 你好 🎉", level: "H" })
    })
  })

  context("when a text is too long", () => {
    it("says how much fits, and makes the code at a lower level", async ({
      page,
      expectAccessible,
    }) => {
      const text = "a".repeat(2000)
      await openTool(page, "/qr-code-generator")
      await expect(page.getByText("Up to 2,331 letters at this level.")).toBeVisible()
      await pick(page, "Error correction", "Highest (30%)")
      await area(page).fill(text)
      await expect(page.getByText("the room of 2,000 letters, and 1,273 fit.")).toBeVisible()
      await expect(area(page)).toHaveAttribute("aria-invalid", "true")
      await expect(code(page)).toHaveCount(0)
      await expect(button(page, "Download PNG")).toBeDisabled()
      await expectAccessible()

      await pick(page, "Error correction", "Low (7%)")
      await expect(page.getByText("many small squares")).toBeVisible()
      expect(await read((await download(page, "PNG")).content)).toEqual({ text, level: "L" })

      await area(page).fill("a".repeat(3000))
      await expect(page.getByText("too long for a QR code")).toBeVisible()
      await expect(page.getByText("and 2,953 fit at most")).toBeVisible()
    })
  })

  context("when phones may not open a link", () => {
    it("says why", anyScreen, async ({ page }) => {
      await openTool(page, "/qr-code-generator")
      await area(page).fill("example.com/menu")
      await expect(page.getByText("put https:// in front of it")).toBeVisible()
      await area(page).fill("https://example.com/menu\n")
      await expect(page.getByText("put https:// in front of it")).toHaveCount(0)
      await expect(page.getByText("a space or a line break around the link")).toBeVisible()
    })
  })

  context("when the browser can't compress a PNG", () => {
    it("says so, and still saves the SVG", anyScreen, async ({ page }) => {
      await page.addInitScript(() => Reflect.deleteProperty(globalThis, "CompressionStream"))
      await openTool(page, "/qr-code-generator")
      await area(page).fill("Hello")
      await button(page, "Download PNG").click()
      await expect(page.getByText("This browser is too old to make a PNG.")).toBeVisible()
      expect((await download(page, "SVG")).name).toBe("qr-code.svg")
    })
  })

  context("when a person goes to another page and back", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/qr-code-generator")
      await area(page).fill("Hello")
      await expect(code(page)).toBeVisible()
      await page.goto("/licenses")
      await page.goBack()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("QR Code Generator")
      await expect(area(page)).toHaveValue("")
      await expect(code(page)).toHaveCount(0)
    })
  })

  context("when the page is reloaded", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/qr-code-generator")
      await area(page).fill("Hello")
      await page.reload()
      await expect(area(page)).toHaveValue("")
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", anyScreen, async ({ browser }) => {
    const all = await Promise.all(
      secrets.map(async (text) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, "/qr-code-generator", async () => {
          await area(page).fill(text)
          await expect(code(page)).toBeVisible()
          await download(page, "PNG")
          await download(page, "SVG")
        })
        await page.close()
        expect(traces.sent + traces.kept).not.toContain(text)
        return traces
      }),
    )
    const [first] = all
    expect(first?.asked.length).toBeGreaterThan(0)
    for (const { asked, kept } of all) {
      expect(asked).toEqual(first?.asked)
      expect(kept).toBe(first?.kept)
    }
  })
})
