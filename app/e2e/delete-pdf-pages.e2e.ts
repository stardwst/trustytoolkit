import { readFile } from "node:fs/promises"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { context, describe, expect, it, openTool } from "./test.ts"

/** A PDF whose pages have widths of 101, 102 and so on, which tell them apart. */
const report = async (
  pages: number,
  build: (doc: PDFDocument) => Promise<void> = async () => {},
) => {
  const doc = await PDFDocument.create()
  for (let index = 1; index <= pages; index += 1) {
    doc.addPage([100 + index, 200]).drawText(`Page ${index}`, { x: 10, y: 100, size: 20 })
  }
  await build(doc)
  const buffer = Buffer.from(await doc.save())
  return { name: "report.pdf", mimeType: "application/pdf", buffer }
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })
const tile = (page: Page, number: number) =>
  page.getByRole("checkbox", { name: `Page ${number}`, exact: true })

const downloadedWidths = async (page: Page): Promise<number[]> => {
  const started = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  const file = await started
  expect(file.suggestedFilename()).toBe("report-edited.pdf")
  const doc = await PDFDocument.load(await readFile(await file.path()))
  return doc.getPages().map((sheet) => sheet.getWidth())
}

describe("Delete PDF Pages", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/delete-pdf-pages")
  })

  context("when a person chooses pages", () => {
    it("gives them a PDF without those", async ({ page, expectAccessible }) => {
      await page.locator('input[type="file"]').setInputFiles([await report(5)])
      await expect(button(page, "Delete pages")).toBeDisabled()
      await tile(page, 2).click()
      await tile(page, 4).click()
      await expect(page.getByRole("textbox", { name: "Pages to delete" })).toHaveValue("2, 4")
      await expect(page.getByText("The new PDF will have 3 pages.")).toBeVisible()
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(5)
      await expectAccessible()
      await button(page, "Delete pages").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
      expect(await downloadedWidths(page)).toEqual([101, 103, 105])
    })
  })

  context("when every page is chosen", () => {
    it("says that one has to stay", async ({ page }) => {
      await page.locator('input[type="file"]').setInputFiles([await report(3)])
      await button(page, "Choose all").click()
      await expect(page.getByText("At least one page has to stay.")).toBeVisible()
      await expect(button(page, "Delete pages")).toBeDisabled()
      await tile(page, 2).click()
      await button(page, "Delete pages").click()
      expect(await downloadedWidths(page)).toEqual([102])
    })
  })

  context("when other files are attached to the PDF", () => {
    it("says that they stay", async ({ page }) => {
      const file = await report(2, (doc) => doc.attach(new Uint8Array([1]), "invoice.xml"))
      await page.locator('input[type="file"]').setInputFiles([file])
      await expect(page.getByText("They stay in the new PDF.")).toBeVisible()
    })
  })

  context("when nothing tells what each page needs", () => {
    it("says that parts of deleted pages may be left", async ({ page, expectAccessible }) => {
      const name = "../../tools/split-pdf/src/pages/fixtures/predictor-tiff.pdf"
      const buffer = await readFile(new URL(name, import.meta.url))
      const file = { name: "report.pdf", mimeType: "application/pdf", buffer }
      await page.locator('input[type="file"]').setInputFiles([file])
      await tile(page, 2).click()
      await button(page, "Delete pages").click()
      await expect(page.getByText("may still contain parts of the pages you deleted")).toBeVisible()
      await expectAccessible()
    })
  })

  context("when a PDF has hundreds of pages", () => {
    it("draws only those that are looked at", async ({ page }) => {
      await page.locator('input[type="file"]').setInputFiles([await report(400)])
      const pictures = page.getByRole("listitem").locator("img")
      await expect(tile(page, 400)).toBeAttached()
      // This is about how many are drawn, not how fast. The first takes under a second, but every
      // browser at work at the same time can make it several.
      await expect(pictures.first()).toBeVisible({ timeout: 15_000 })
      await tile(page, 1).focus()
      await page.keyboard.press("End")
      await expect(tile(page, 400)).toBeFocused()
      await expect(page.getByRole("listitem").last().locator("img")).toBeVisible({
        timeout: 15_000,
      })
      expect(await pictures.count()).toBeLessThan(100)
    })
  })
})
