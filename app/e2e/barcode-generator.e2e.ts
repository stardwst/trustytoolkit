import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import type { Page } from "@playwright/test"
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader"

import { button } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"
import { secrets, tracesOf } from "./typing.ts"

const text = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true })
const number = (page: Page) => page.getByRole("textbox", { name: "Number", exact: true })
const code = (page: Page, holds: string, type = "Code 128") =>
  page.getByRole("img", { name: `${type} barcode ${holds}`, exact: true })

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
      await expect(code(page, "036000291452", "UPC-A")).toBeVisible()
      await expect(page.getByText("was added at the end")).toHaveCount(0)
      await number(page).fill("5901234123457")
      await expect(page.getByText("the number of a product, choose EAN-13.")).toBeVisible()
    })
  })

  context("when a book has a small barcode beside the main one", () => {
    it("says which digits to leave out", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await pick(page, "Type", "EAN-13, for products")
      await number(page).fill("9780201379624 51299")
      await expect(page.getByText("The last 5 digits seem to be the small extra")).toBeVisible()
      await number(page).fill("９７８0201379624")
      await expect(code(page, "9780201379624", "EAN-13")).toBeVisible()
    })
  })

  context("when a person types without a pause", () => {
    it("tells a screen reader about the barcode once", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      const spoken = page.getByRole("status").filter({ hasText: "In print" })
      await page.evaluate(() => {
        const said: string[] = []
        const look = () => {
          const outputs = [...document.querySelectorAll("output")].map((node) => node.textContent)
          const all = outputs.filter((output) => output !== "").join(" | ")
          if (all !== "" && all !== said.at(-1)) said.push(all)
        }
        new MutationObserver(look).observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
        })
        Object.assign(globalThis, { said })
      })
      await text(page).pressSequentially("Shelf 12-B", { delay: 30 })
      await expect(spoken).toHaveCount(1)
      const said = await page.evaluate(() => (globalThis as unknown as { said: string[] }).said)
      expect(said).toHaveLength(1)
    })
  })

  context("when there is little room for a long barcode", () => {
    it("says to scan the file, and still saves one that scans", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 })
      await openTool(page, "/barcode-generator")
      await text(page).fill("Shelf 12-B, row 7, left")
      await expect(page.getByText("Scan the file or a print, not this preview.")).toBeVisible()
      const { content } = await download(page, "PNG")
      expect((await read(content)).text).toBe("Shelf 12-B, row 7, left")
      await text(page).fill("A1")
      await expect(code(page, "A1")).toBeVisible()
      await expect(page.getByText("Scan the file or a print")).toHaveCount(0)
    })
  })

  context("when a person needs a QR code", () => {
    it("has a link to that page, which has one back", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("Hello")
      const [other] = await Promise.all([
        page.waitForEvent("popup"),
        page.getByRole("link", { name: /^QR Code Generator/ }).click(),
      ])
      await expect(other.getByRole("heading", { level: 1 })).toHaveText("QR Code Generator")
      const back = other.getByRole("link", { name: /^Barcode Generator/ })
      await expect(back).toHaveAttribute("href", "/barcode-generator")
      await expect(text(page)).toHaveValue("Hello")
    })
  })

  context("when a product's number is typed for a box", () => {
    it("says how to make the box's number from it", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await pick(page, "Type", "ITF-14, for boxes")
      await number(page).fill("5901234123457")
      await expect(page.getByText("put a digit from 1 to 8 in front")).toBeVisible()
      await number(page).fill("1590123412345")
      await expect(code(page, "15901234123454", "ITF-14")).toBeVisible()
      await expect(page.getByText("Printed straight on corrugated board").first()).toBeVisible()
      await expect(page.getByText("put a digit from 1 to 8 in front")).toHaveCount(0)
    })
  })

  context("when a type can't have what was typed", () => {
    it("says which letters, and what it changed", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("Żółw")
      await expect(page.getByText("This can't be in Code 128: Ż ó ł")).toBeVisible()
      await text(page).fill("A1\tA2")
      await expect(page.getByText("There is a tab in this")).toBeVisible()
      await text(page).fill("(01)09501101530003")
      await expect(page.getByText("This looks like the text of a GS1-128")).toBeVisible()
      await text(page).fill("\u200B")
      await expect(page.getByText("Your barcode appears here as you type.")).toBeVisible()
      await expect(button(page, "Download PNG")).toBeDisabled()
      await pick(page, "Type", "Code 39, for older scanners")
      await text(page).fill("box 7")
      await expect(page.getByText("so yours were changed")).toBeVisible()
      await expect(code(page, "BOX 7", "Code 39")).toBeVisible()
    })
  })

  context("when the text under the bars isn't wanted", () => {
    it("leaves it out", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("A1")
      await page.getByText("Show the text under the bars").click()
      await expect(page.getByRole("checkbox")).not.toBeChecked()
      const { content } = await download(page, "SVG")
      expect(content.toString()).not.toContain("stroke")
    })
  })

  context("when the browser can't compress a PNG", () => {
    it("says so, and still saves the SVG", anyScreen, async ({ page }) => {
      await page.addInitScript(() => Reflect.deleteProperty(globalThis, "CompressionStream"))
      await openTool(page, "/barcode-generator")
      await text(page).fill("Hello")
      await button(page, "Download PNG").click()
      await expect(page.getByText("This browser is too old to make a PNG.")).toBeVisible()
      expect((await download(page, "SVG")).name).toBe("barcode.svg")
    })
  })

  context("when a person goes to another page and back", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("Hello")
      await expect(code(page, "Hello")).toBeVisible()
      await page.goto("/licenses")
      await page.goBack()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Barcode Generator")
      await expect(text(page)).toHaveValue("")
      await expect(page.getByRole("img", { name: /barcode Hello/ })).toHaveCount(0)
    })
  })

  context("when the page is reloaded", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/barcode-generator")
      await text(page).fill("Hello")
      await page.reload()
      await expect(text(page)).toHaveValue("")
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", anyScreen, async ({ browser }) => {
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
