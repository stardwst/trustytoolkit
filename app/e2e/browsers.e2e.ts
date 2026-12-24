import { readFile } from "node:fs/promises"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { draw, type Upload } from "./images.ts"
import { refuseWebAssembly, takeAway } from "./pictures.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const pdf = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n") }
const heic = {
  name: "a.heic",
  mimeType: "image/heic",
  buffer: await readFile(new URL("../../image/fixtures/heic/several.heic", import.meta.url)),
}

const onePage = async () => {
  const doc = await PDFDocument.create()
  doc.addPage([300, 400])
  return { ...pdf, buffer: Buffer.from(await doc.save()) }
}

const drawn = (name: string) => (page: Page) => draw(page, name, { width: 60, height: 40 })

/** Has see-through parts, which a page can only put on white by drawing it. */
const logo = (page: Page) => draw(page, "a.png", { width: 60, height: 40, look: "logo" })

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
    { tool: "crop-image", file: drawn("a.png"), start: press("Crop image") },
    { tool: "compress-pdf", file: async () => pdf },
    { tool: "heic-to-png", file: async () => heic },
    { tool: "jpg-to-png", file: drawn("a.jpg") },
    { tool: "compress-jpg", file: drawn("a.jpg"), start: press("Compress JPGs") },
    { tool: "compress-png", file: drawn("a.png"), start: press("Compress PNGs") },
  ],
  // It has a writer of its own, and gets by without a canvas.
  DecompressionStream: [{ tool: "png-to-jpg", file: drawn("a.png") }],
  OffscreenCanvas: [
    { tool: "heic-to-jpg", file: async () => heic },
    { tool: "webp-to-jpg", file: drawn("a.webp") },
  ],
  CompressionStream: [
    { tool: "webp-to-png", file: drawn("a.webp") },
    { tool: "jpg-to-pdf", file: drawn("a.png"), start: press("Create PDF") },
    { tool: "png-to-pdf", file: logo, start: press("Create PDF") },
    { tool: "heic-to-png", file: async () => heic },
    { tool: "jpg-to-png", file: drawn("a.jpg") },
  ],
}

/** They say so as soon as they have looked at a file. */
const drawing: Case[] = [
  { tool: "compress-image", file: drawn("a.png") },
  { tool: "resize-image", file: drawn("a.png") },
  { tool: "image-color-picker", file: drawn("a.png") },
  { tool: "crop-image", file: drawn("a.png") },
  { tool: "gif-maker", file: drawn("a.png") },
  { tool: "jpg-to-pdf", file: drawn("a.webp") },
  { tool: "pdf-to-jpg", file: onePage },
  { tool: "webp-to-pdf", file: drawn("a.webp") },
  { tool: "compress-jpg", file: drawn("a.jpg") },
  { tool: "compress-png", file: drawn("a.png") },
]

describe("A tool in a browser that can't do its work", anyScreen, () => {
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

  context("when the browser can't unpack a PNG", () => {
    it("says so in png-to-pdf, and doesn't call the PNG damaged", async ({ page }) => {
      await openTool(page, "/png-to-pdf")
      const upload = await drawn("a.png")(page)
      await takeAway(page, "DecompressionStream")
      await openTool(page, "/png-to-pdf")
      await page.locator('input[type="file"]').setInputFiles([upload])
      await expect(page.getByText("This browser is too old to work on images")).toBeVisible()
      await expect(page.getByText("damaged")).toHaveCount(0)
    })
  })

  context("when the browser has no canvas off the page, which PNG to JPG doesn't need", () => {
    it("converts the PNG", async ({ page }) => {
      await openTool(page, "/png-to-jpg")
      const upload = await drawn("a.png")(page)
      await takeAway(page, "OffscreenCanvas")
      await openTool(page, "/png-to-jpg")
      await page.locator('input[type="file"]').setInputFiles([upload])
      await expect(page.getByText("Your JPG is ready.")).toBeVisible()
    })
  })

  context("when the browser has no canvas off the page, which PNG to PDF rarely needs", () => {
    it("takes a see-through PNG, and says that it turns white", async ({ page }) => {
      await openTool(page, "/png-to-pdf")
      const upload = await logo(page)
      await takeAway(page, "OffscreenCanvas")
      await openTool(page, "/png-to-pdf")
      await page.locator('input[type="file"]').setInputFiles([upload])
      await expect(
        page.getByText("See-through parts of an image are white in the PDF"),
      ).toBeVisible()
      await press("Create PDF")(page)
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
    })
  })

  context("when the browser has no canvas off the page", () => {
    for (const { tool, file } of drawing) {
      it(`calls the browser too old in ${tool}, and doesn't ask for access`, async ({ page }) => {
        await openTool(page, `/${tool}`)
        const upload = await file(page)
        await takeAway(page, "OffscreenCanvas")
        await openTool(page, `/${tool}`)
        await page.locator('input[type="file"]').setInputFiles([upload])
        await expect(page.getByText("This browser is too old to work on images")).toBeVisible()
        await expect(page.getByText("blocks")).toHaveCount(0)
      })
    }
  })

  context("when the browser has WebAssembly, but refuses to run it", () => {
    for (const { tool, file, start } of tools["WebAssembly"] ?? []) {
      it(`says so in ${tool}, and doesn't blame the connection`, async ({ page }) => {
        await openTool(page, `/${tool}`)
        const upload = await file(page)
        await refuseWebAssembly(page)
        await openTool(page, `/${tool}`)
        await page.locator('input[type="file"]').setInputFiles([upload])
        await start?.(page)
        // Compress PDF loads its whole engine before it finds out.
        await expect(page.getByText("lacks something the page needs")).toBeVisible({
          timeout: 20_000,
        })
        await expect(page.getByText("Check your connection")).toHaveCount(0)
      })
    }
  })

  context("when the browser lacks something else, and the connection drops", () => {
    it("blames the connection", async ({ page, context: browser }) => {
      await takeAway(page, "CompressionStream")
      await openTool(page, "/compress-image")
      const upload = await drawn("a.png")(page)
      await browser.route("**/*.wasm", (route) => route.abort())
      await page.locator('input[type="file"]').setInputFiles([upload])
      await press("Compress images")(page)
      await expect(page.getByText("Check your connection")).toBeVisible()
      await expect(page.getByText("lacks something the page needs")).toHaveCount(0)
    })
  })
})
