import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { describe, expect, it, onceInWebKit, openTool } from "./test.ts"

const chosen = (page: Page) =>
  page.locator('input[type="file"]').evaluate((input) => (input as HTMLInputElement).files?.length)

describe("The file field of a tool", () => {
  it.skip(onceInWebKit, "What a browser brings back doesn't depend on the screen.")

  it("has forgotten the file for somebody who reloads or comes back", async ({ page }) => {
    await openTool(page, "/rotate-pdf")
    const doc = await PDFDocument.create()
    doc.addPage([300, 400])
    const buffer = Buffer.from(await doc.save())
    const add = async () => {
      const file = { name: "secret.pdf", mimeType: "application/pdf", buffer }
      await page.locator('input[type="file"]').setInputFiles([file])
      await expect(button(page, "Remove secret.pdf")).toBeVisible()
    }
    const wait = () =>
      page.locator("astro-island:not([ssr])").first().waitFor({ state: "attached" })

    await add()
    await page.reload()
    await wait()
    expect(await chosen(page)).toBe(0)
    await add()
    await page.goto("/licenses")
    await page.goBack()
    await wait()
    // Firefox and WebKit may keep the whole page, and then it still shows the file that it has.
    const isShown = (await button(page, "Remove secret.pdf").count()) > 0
    expect(isShown || (await chosen(page)) === 0).toBe(true)
  })
})
