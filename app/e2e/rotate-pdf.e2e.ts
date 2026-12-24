import { readFile, rm, writeFile } from "node:fs/promises"

import { degrees, PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

/** The second page is lying on its right side already. */
const scan = async () => {
  const doc = await PDFDocument.create()
  for (let index = 1; index <= 4; index += 1) {
    const sheet = doc.addPage([200, 300])
    sheet.drawText(`Page ${index}`, { x: 20, y: 200, size: 30 })
    if (index === 2) sheet.setRotation(degrees(90))
  }
  const buffer = Buffer.from(await doc.save())
  return { name: "scan.pdf", mimeType: "application/pdf", buffer }
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

const downloadedAngles = async (page: Page): Promise<number[]> => {
  const started = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  const file = await started
  expect(file.suggestedFilename()).toBe("scan-rotated.pdf")
  const doc = await PDFDocument.load(await readFile(await file.path()))
  return doc.getPages().map((sheet) => sheet.getRotation().angle)
}

describe("Rotate PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/rotate-pdf")
  })

  context("when no pages are chosen", () => {
    it("turns all of them", async ({ page, expectAccessible }) => {
      await page.locator('input[type="file"]').setInputFiles([await scan()])
      await expect(button(page, "Save rotated PDF")).toBeDisabled()
      await button(page, "Turn right").click()
      await expect(page.getByText("4 pages are turned.")).toBeVisible()
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(4)
      await expectAccessible()
      await button(page, "Save rotated PDF").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
      expect(await downloadedAngles(page)).toEqual([90, 180, 90, 90])
    })
  })

  context("when some pages are chosen", () => {
    it("turns only those, and says which are turned", anyScreen, async ({ page }) => {
      await page.locator('input[type="file"]').setInputFiles([await scan()])
      await page.getByRole("checkbox", { name: "Page 2" }).click()
      await button(page, "Turn left").click()
      await expect(page.getByRole("checkbox", { name: "Page 2, turned left" })).toBeChecked()
      await button(page, "Clear").click()
      await page.getByRole("textbox", { name: "Pages to turn" }).fill("3-4")
      await button(page, "Turn right").click()
      await button(page, "Turn right").click()
      await expect(page.getByRole("checkbox", { name: "Page 4, turned upside down" })).toBeVisible()
      await button(page, "Save rotated PDF").click()
      expect(await downloadedAngles(page)).toEqual([0, 0, 180, 180])
    })
  })

  context("when pages are turned a second time", anyScreen, () => {
    it("says so again to screen readers, though as many are turned", async ({ page }) => {
      await page.locator('input[type="file"]').setInputFiles([await scan()])
      const said = page.getByRole("status").getByText("Turned right.")
      await button(page, "Turn right").click()
      const first = await said.elementHandle()
      await button(page, "Turn right").click()
      // A screen reader reads what is new in a status, not what stays.
      await expect.poll(() => first?.evaluate((node) => node.isConnected)).toBe(false)
      await expect(said).toBeAttached()
    })
  })

  context("when pages are turned back", () => {
    it("has nothing left to save", anyScreen, async ({ page }) => {
      await page.locator('input[type="file"]').setInputFiles([await scan()])
      await button(page, "Turn right").click()
      await button(page, "Save rotated PDF").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()
      await button(page, "Turn left").click()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await expect(button(page, "Save rotated PDF")).toBeDisabled()
    })
  })

  context("when the file is gone by the time it is saved", () => {
    it("says that it failed, and keeps what was turned", anyScreen, async ({ page }, testInfo) => {
      const path = testInfo.outputPath("scan.pdf")
      await writeFile(path, (await scan()).buffer)
      await page.locator('input[type="file"]').setInputFiles(path)
      await button(page, "Turn right").click()
      await rm(path)
      await button(page, "Save rotated PDF").click()
      await expect(page.getByText("The PDF couldn't be saved.")).toBeVisible()
      await expect(page.getByRole("checkbox", { name: "Page 1, turned right" })).toBeVisible()
      await expect(button(page, "Save rotated PDF")).toBeEnabled()
    })
  })
})
