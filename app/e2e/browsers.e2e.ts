import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { draw, type Upload } from "./images.ts"
import { takeAway } from "./pictures.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

const pdf = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n") }
const heic = {
  name: "a.heic",
  mimeType: "image/heic",
  buffer: await readFile(new URL("../../tools/heic-to-jpg/fixtures/several.heic", import.meta.url)),
}

const drawn = (name: string) => (page: Page) => draw(page, name, { width: 60, height: 40 })

type Case = {
  tool: string
  file: (page: Page) => Promise<Upload>
  start?: (page: Page) => Promise<void>
}

const press = (name: string) => (page: Page) =>
  page.getByRole("button", { name, exact: true }).click()

const tools: Record<string, Case[]> = {
  WebAssembly: [
    { tool: "heic-to-jpg", file: async () => heic },
    { tool: "webp-to-jpg", file: drawn("a.webp") },
    { tool: "webp-to-png", file: drawn("a.webp") },
    { tool: "compress-image", file: drawn("a.png"), start: press("Compress images") },
    {
      tool: "resize-image",
      file: drawn("a.png"),
      start: async (page) => {
        await page.getByRole("textbox", { name: "Width", exact: true }).fill("30")
        await press("Resize images")(page)
      },
    },
    { tool: "compress-pdf", file: async () => pdf },
  ],
  OffscreenCanvas: [
    { tool: "heic-to-jpg", file: async () => heic },
    { tool: "webp-to-jpg", file: drawn("a.webp") },
  ],
  CompressionStream: [
    { tool: "webp-to-png", file: drawn("a.webp") },
    { tool: "jpg-to-pdf", file: drawn("a.png"), start: press("Create PDF") },
  ],
}

describe("A tool in a browser that can't do its work", () => {
  for (const [part, cases] of Object.entries(tools)) {
    context(`when the browser has no ${part}`, () => {
      for (const { tool, file, start } of cases) {
        it(`says so in ${tool}, and blames nothing else`, async ({ page }) => {
          await openTool(page, `/${tool}`)
          const upload = await file(page)
          await takeAway(page, part)
          await openTool(page, `/${tool}`)
          await page.locator('input[type="file"]').setInputFiles([upload])
          await start?.(page)
          await expect(page.getByText("lacks something the page needs")).toBeVisible()
          await expect(page.getByText("Check your connection")).toHaveCount(0)
        })
      }
    })
  }
})
