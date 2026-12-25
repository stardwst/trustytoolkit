import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

/** The fonts that a page asks the server for, from now on. */
const fontsAsked = (page: Page): string[] => {
  const asked: string[] = []
  page.on("request", (request) => {
    // By its address, as a browser could take a preloaded file for another kind.
    const { pathname } = new URL(request.url())
    if (pathname.endsWith(".woff2")) asked.push(pathname)
  })
  return asked
}

describe("the interface font", () => {
  context("when a page is in English", () => {
    it("loads as one file", anyScreen, async ({ page }) => {
      const asked = fontsAsked(page)
      await page.goto("/", { waitUntil: "networkidle" })
      expect(asked).toEqual([expect.stringMatching(/^\/_astro\/google-sans-latin\..*woff2$/)])
      const loaded = await page.evaluate(() => document.fonts.check('650 16px "Google Sans"'))
      expect(loaded).toBe(true)
    })

    it(
      "asks for it in the head, as lines break anew when it comes late",
      anyScreen,
      async ({ page }) => {
        const asked = fontsAsked(page)
        await page.goto("/", { waitUntil: "networkidle" })
        const early = page.locator('head link[rel="preload"][as="font"]')
        await expect(early).toHaveCount(1)
        expect(asked).toEqual([await early.getAttribute("href")])
      },
    )
  })

  context("when files have names in other scripts", () => {
    it("asks for no font, which would tell the server about them", anyScreen, async ({ page }) => {
      const asked = fontsAsked(page)
      await openTool(page, "/merge-pdf")
      await page.evaluate(() => document.fonts.ready)
      expect(asked).toHaveLength(1)

      const doc = await PDFDocument.create()
      doc.addPage()
      const buffer = Buffer.from(await doc.save())
      const names = ["Звіт за рік.pdf", "عقد الإيجار.pdf", "契約書.pdf", "Żółć.pdf"]
      await page
        .locator('input[type="file"]')
        .setInputFiles(names.map((name) => ({ name, mimeType: "application/pdf", buffer })))
      await Promise.all(names.map((name) => expect(page.getByText(name).first()).toBeVisible()))
      await page.evaluate(() => document.fonts.ready)
      await page.waitForLoadState("networkidle")
      expect(asked).toHaveLength(1)
    })
  })
})
