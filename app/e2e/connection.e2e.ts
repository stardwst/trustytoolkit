import { readFile } from "node:fs/promises"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { add, button, draw, type Upload } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const pdf = async (): Promise<Upload> => {
  const doc = await PDFDocument.create()
  doc.addPage([300, 400]).drawText("Hello", { x: 40, y: 200 })
  doc.addPage([300, 400])
  return { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) }
}
const picture = (name: string) => (page: Page) => draw(page, name, { width: 60, height: 40 })
const photo = picture("a.jpg")
const heic = async (): Promise<Upload> => ({
  name: "a.heic",
  mimeType: "image/heic",
  buffer: await readFile(new URL("../../image/fixtures/heic/several.heic", import.meta.url)),
})

type Case = {
  tool: string
  file: (page: Page) => Promise<Upload>
  /** What the page only has once it has looked at the file. */
  ready: (page: Page) => Promise<void>
}

/** The tool's code, which can be large, only comes now, and WebKit on a busy computer takes its time. */
const enabled = (name: string) => (page: Page) =>
  expect(button(page, name)).toBeEnabled({ timeout: 15_000 })
const shown = (text: string) => (page: Page) => expect(page.getByText(text)).toBeVisible()

const hasPages = (page: Page) => expect(page.getByRole("checkbox")).toHaveCount(2)

const tools: Case[] = [
  { tool: "compress-image", file: photo, ready: enabled("Compress images") },
  { tool: "resize-image", file: photo, ready: shown("60 × 40 pixels") },
  { tool: "image-color-picker", file: photo, ready: shown("60 × 40 pixels") },
  { tool: "crop-image", file: photo, ready: shown("60 × 40 pixels") },
  { tool: "gif-maker", file: photo, ready: shown("60 × 40 pixels") },
  { tool: "jpg-to-pdf", file: photo, ready: enabled("Create PDF") },
  { tool: "png-to-pdf", file: picture("a.png"), ready: enabled("Create PDF") },
  { tool: "webp-to-pdf", file: picture("a.webp"), ready: enabled("Create PDF") },
  { tool: "compress-jpg", file: photo, ready: enabled("Compress JPGs") },
  { tool: "compress-png", file: picture("a.png"), ready: enabled("Compress PNGs") },
  { tool: "split-pdf", file: pdf, ready: shown("0 of 2 chosen") },
  { tool: "rotate-pdf", file: pdf, ready: hasPages },
  { tool: "delete-pdf-pages", file: pdf, ready: hasPages },
  { tool: "merge-pdf", file: pdf, ready: shown("Add at least two files") },
  { tool: "sign-pdf", file: pdf, ready: enabled("Add signature") },
]

describe("A tool whose own code can't be loaded", anyScreen, () => {
  for (const { tool, file, ready } of tools) {
    context(`when the connection drops before a file is added to ${tool}`, () => {
      it("keeps the file, blames the connection, and goes on with the next try", async ({
        page,
        context: browser,
        expectAccessible,
      }) => {
        await openTool(page, `/${tool}`)
        const upload = await file(page)
        await browser.setOffline(true)
        await add(page, upload)
        await expect(page.getByText("The tool couldn't be loaded.")).toBeVisible()
        await expect(button(page, `Remove ${upload.name}`)).toBeVisible()
        await expect(page.getByText("can't be")).toHaveCount(0)
        await expectAccessible()

        await browser.setOffline(false)
        await button(page, "Try again").click()
        await ready(page)
        await expect(button(page, "Try again")).toHaveCount(0)
      })
    })
  }
})

type Converter = { tool: string; file: (page: Page) => Promise<Upload>; done: string }

const converters: Converter[] = [
  { tool: "png-to-jpg", file: picture("a.png"), done: "Your JPG is ready." },
  { tool: "jpg-to-png", file: photo, done: "Your PNG is ready." },
  { tool: "heic-to-png", file: heic, done: "3 PNGs are ready." },
]

describe("A converter that can't be loaded", () => {
  for (const { tool, file, done } of converters) {
    context(`when the connection drops before a file is added to ${tool}`, () => {
      it(
        "blames the connection, and converts the file once it is back",
        anyScreen,
        async ({ page, context: browser, expectAccessible }) => {
          await openTool(page, `/${tool}`)
          const upload = await file(page)
          await browser.setOffline(true)
          await add(page, upload)
          const problem = page.getByText(
            `${upload.name} couldn't be converted. Check your connection`,
          )
          await expect(problem).toBeVisible()
          await expect(page.getByText("lacks something the page needs")).toHaveCount(0)
          await expectAccessible()

          await browser.setOffline(false)
          await add(page, upload)
          await expect(page.getByText(done)).toBeVisible()
          await expect(problem).toHaveCount(0)
        },
      )
    })
  }
})
