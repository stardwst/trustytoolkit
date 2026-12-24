import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { context, describe, expect, it, openTool } from "./test.ts"

// Playwright copies the whole page for its trace at every step. With hundreds of tiles, that stops
// Firefox for up to a second each time while pages are drawn, and the test runs out of time. Only a
// whole file can do without, so this has one of its own.
it.use({ trace: { mode: "retain-on-failure", snapshots: false } })

const report = async (pages: number) => {
  const doc = await PDFDocument.create()
  for (let index = 1; index <= pages; index += 1) {
    doc.addPage([200, 200]).drawText(`Page ${index}`, { x: 10, y: 100, size: 20 })
  }
  const buffer = Buffer.from(await doc.save())
  return { name: "report.pdf", mimeType: "application/pdf", buffer }
}

const tile = (page: Page, number: number) =>
  page.getByRole("checkbox", { name: `Page ${number}`, exact: true })

describe("The page picker", () => {
  context("when a PDF has hundreds of pages", () => {
    it("draws only those that are looked at", async ({ page }) => {
      await openTool(page, "/delete-pdf-pages")
      await page.locator('input[type="file"]').setInputFiles([await report(400)])
      const pictures = page.getByRole("listitem").locator("img")
      await expect(tile(page, 400)).toBeAttached()
      // This is about how many are drawn, not how fast. `toBeVisible` would slow the drawing down: in
      // Firefox, it takes six times as long as this until the last page is there.
      await pictures.first().waitFor({ timeout: 15_000 })
      await tile(page, 1).focus()
      await page.keyboard.press("End")
      await expect(tile(page, 400)).toBeFocused()
      await page.getByRole("listitem").last().locator("img").waitFor({ timeout: 15_000 })
      expect(await pictures.count()).toBeLessThan(100)
    })
  })
})
