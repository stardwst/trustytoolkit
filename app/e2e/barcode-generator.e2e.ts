import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import type { Page } from "@playwright/test"
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader"

import { button } from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"
import { secrets, tracesOf } from "./typing.ts"

const text = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true })
const number = (page: Page) => page.getByRole("textbox", { name: "Number", exact: true })
const code = (page: Page, holds: string) =>
  page.getByRole("img", { name: `Barcode ${holds}`, exact: true })

/** What another program reads in a picture. */
const read = async (picture: Buffer) => {
  const wasm = createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm")
  const { buffer: wasmBinary } = Uint8Array.from(await readFile(wasm))
  prepareZXingModule({ overrides: { wasmBinary } })
  const [found] = await readBarcodes(Uint8Array.from(picture))
  return { text: found?.text, format: found?.format }
}

const download = async (page: Page, name: "PNG" | "SVG") => {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, `Download ${name}`).click(),
  ])
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) }
}

const pick = async (page: Page, label: string, option: string | RegExp) => {
  await page.getByRole("combobox", { name: label }).click()
  await page.getByRole("option", { name: option }).click()
}

describe("Barcode Generator", () => {
  context("when a person types a text", () => {
    it("shows a barcode that scans, and saves the same one", async ({ page, expectAccessible }) => {
      await openTool(page, "/barcode-generator")
      await expect(page.getByText("Your barcode appears here as you type.")).toBeVisible()
      await expect(button(page, "Download PNG")).toBeDisabled()
      await expectAccessible()

      await text(page).pressSequentially("Shelf 12-B")
      await expect(page.getByText("In print, make it at least")).toBeVisible()
      await expectAccessible()
      const expected = { text: "Shelf 12-B", format: "Code128" }
      expect(await read(await code(page, "Shelf 12-B").screenshot())).toEqual(expected)

      const png = await download(page, "PNG")
      expect(png.name).toBe("barcode.png")
      expect(await read(png.content)).toEqual(expected)

      const svg = await download(page, "SVG")
      expect(svg.name).toBe("barcode.svg")
      expect(svg.content.toString()).not.toContain("Shelf")
      const sheet = await page.context().newPage()
      await sheet.setContent(svg.content.toString())
      const drawing = sheet.locator("svg")
      // In its size for print, the narrowest bar is about as wide as a pixel of the screen.
      await drawing.evaluate((element) =>
        Object.assign(element.style, { width: "900px", height: "auto" }),
      )
      expect(await read(await drawing.screenshot())).toEqual(expected)
    })
  })

  context("when a person has the number of a product", () => {
    it("adds the last digit, and refuses one with a typo", async ({ page, expectAccessible }) => {
      await openTool(page, "/barcode-generator")
      await pick(page, "Type", "EAN-13, for products")
      await number(page).fill("5901")
      await expect(page.getByText("4 of 12 digits so far.")).toBeVisible()
      await number(page).fill("590123412345")
      await expect(page.getByText("The check digit 7 was added at the end.")).toBeVisible()
      await pick(page, "PNG size", /^Large, 904 × [\d,]+ pixels$/)
      const { content } = await download(page, "PNG")
      expect(content.readUInt32BE(16)).toBe(904)
      expect(await read(content)).toEqual({ text: "5901234123457", format: "EAN13" })

      await number(page).fill("5901234123475")
      await expect(page.getByText("it should be 1 and not 5")).toBeVisible()
      await expect(number(page)).toHaveAttribute("aria-invalid", "true")
      await expect(button(page, "Download SVG")).toBeDisabled()
      await expectAccessible()

      await number(page).fill("036000291452")
      await expect(page.getByText("choose UPC-A")).toBeVisible()
      await pick(page, "Type", "UPC-A, for products in the US and Canada")
      await expect(code(page, "036000291452")).toBeVisible()
      await expect(page.getByText("was added at the end")).toHaveCount(0)
    })
  })

  context("when a type can't have what was typed", () => {
    it("says which letters, and what it changed", async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("Żółw")
      await expect(page.getByText("This can't be in Code 128: Ż ó ł")).toBeVisible()
      await pick(page, "Type", "Code 39, for older scanners")
      await text(page).fill("box 7")
      await expect(page.getByText("so yours were changed")).toBeVisible()
      await expect(code(page, "BOX 7")).toBeVisible()
    })
  })

  context("when the text under the bars isn't wanted", () => {
    it("leaves it out", async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("A1")
      await page.getByText("Show the text under the bars").click()
      await expect(page.getByRole("checkbox")).not.toBeChecked()
      const { content } = await download(page, "SVG")
      expect(content.toString()).not.toContain("stroke")
    })
  })

  context("when the browser can't compress a PNG", () => {
    it("says so, and still saves the SVG", async ({ page }) => {
      await page.addInitScript(() => Reflect.deleteProperty(globalThis, "CompressionStream"))
      await openTool(page, "/barcode-generator")
      await text(page).fill("Hello")
      await button(page, "Download PNG").click()
      await expect(page.getByText("This browser is too old to make a PNG.")).toBeVisible()
      expect((await download(page, "SVG")).name).toBe("barcode.svg")
    })
  })

  context("when the page is reloaded", () => {
    it("has forgotten the text", async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("Hello")
      await page.reload()
      await expect(text(page)).toHaveValue("")
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", async ({ browser }) => {
    const all = await Promise.all(
      secrets.map(async (secret) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, "/barcode-generator", async () => {
          await text(page).fill(secret)
          await expect(text(page)).toHaveValue(secret)
          await text(page).fill(`Key ${secret.length}`)
          await download(page, "PNG")
          await download(page, "SVG")
        })
        await page.close()
        expect(traces.sent + traces.kept).not.toContain(secret)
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
