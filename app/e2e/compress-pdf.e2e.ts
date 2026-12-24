import { readFile } from "node:fs/promises"

import { PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

type Upload = { name: string; mimeType: string; buffer: Buffer }

const upload = async (name: string, doc: PDFDocument): Promise<Upload> => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from(await doc.save()),
})

const side = 1200

/** Colors that flow into each other, with a little noise that keeps them from packing well. */
const photo = Uint8Array.from({ length: side * side * 3 }, (_, index) => {
  const pixel = Math.floor(index / 3)
  const wave = Math.sin((pixel % side) / 200 + (index % 3)) * Math.cos(pixel / side / 300)
  return Math.round(120 + wave * 90 + ((index * 7919) % 11))
})

const sign = (doc: PDFDocument): void => {
  const value = doc.context.obj({ Type: "Sig", ByteRange: [0, 1, 2, 3], Name: PDFString.of("Ann") })
  const field = doc.context.obj({ FT: "Sig", V: doc.context.register(value) })
  const form = doc.context.obj({ Fields: [doc.context.register(field)], SigFlags: 3 })
  doc.catalog.set(PDFName.of("AcroForm"), form)
}

/** A page with text and a photo that has far more detail than its place can show. */
const scan = async (name: string, { isSigned = false } = {}): Promise<Upload> => {
  const doc = await PDFDocument.create()
  if (isSigned) sign(doc)
  const page = doc.addPage([400, 400])
  page.drawText("Total: 42", { x: 20, y: 360 })
  const image = doc.context.flateStream(photo, {
    Type: "XObject",
    Subtype: "Image",
    Width: side,
    Height: side,
    BitsPerComponent: 8,
    ColorSpace: "DeviceRGB",
  })
  const key = page.node.newXObject("Photo", doc.context.register(image))
  const code = `q 216 0 0 216 20 20 cm ${key.toString()} Do Q`
  page.node.addContentStream(doc.context.register(doc.context.flateStream(code)))
  return upload(name, doc)
}

const plain = async (name: string, password?: string): Promise<Upload> => {
  const doc = await PDFDocument.create()
  doc.addPage([200, 200])
  if (password !== undefined) await doc.encrypt({ userPassword: password, ownerPassword: password })
  return upload(name, doc)
}

const signed = async (name: string): Promise<Upload> => {
  const doc = await PDFDocument.create()
  doc.addPage([200, 200])
  sign(doc)
  return upload(name, doc)
}

const add = (page: Page, file: Upload) => page.locator('input[type="file"]').setInputFiles(file)

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

/**
 * The local server packs the engine, 10 MB of code, anew for each page that asks for it. With a test
 * in every core, that takes far longer than the engine itself needs to start.
 */
const patient = { timeout: 45_000 }

const compress = async (page: Page) => {
  await expect(button(page, "Compress PDF")).toBeEnabled(patient)
  await button(page, "Compress PDF").click()
}

const download = (page: Page) => page.getByRole("link", { name: "Download" })

const downloaded = async (page: Page, name: string): Promise<Buffer> => {
  const waiting = page.waitForEvent("download")
  await download(page).click()
  const file = await waiting
  expect(file.suggestedFilename()).toBe(name)
  return readFile(await file.path())
}

describe("Compress PDF", () => {
  it.describe.configure({ timeout: 90_000 })

  it.beforeEach(async ({ page }) => {
    await openTool(page, "/compress-pdf")
  })

  context("when a person compresses a file", () => {
    it("gives them a smaller one, and says by how much", async ({ page, expectAccessible }) => {
      const file = await scan("scan.pdf")
      await add(page, file)
      await expect(button(page, "Compress PDF")).toBeEnabled(patient)
      await expectAccessible()
      await compress(page)
      await expect(page.getByText(/^\S+ MB is now \S+ kB, \d\d% smaller\.$/)).toBeVisible()
      await expectAccessible()

      const result = await downloaded(page, "scan-compressed.pdf")
      expect(result.length).toBeLessThan(file.buffer.length / 4)
      expect((await PDFDocument.load(result)).getPageCount()).toBe(1)
    })

    it(
      "sends nothing, and downloads the engine only once a file is added",
      anyScreen,
      async ({ page }) => {
        const sent: string[] = []
        const engine: string[] = []
        page.context().on("request", (request) => {
          if (request.method() !== "GET") sent.push(request.url())
          if (request.url().endsWith(".wasm")) engine.push(request.url())
        })
        await openTool(page, "/compress-pdf")
        expect(engine).toEqual([])
        await add(page, await scan("scan.pdf"))
        await compress(page)
        await expect(download(page)).toBeVisible()
        expect(engine).toHaveLength(1)
        expect(new URL(engine[0] ?? "").origin).toBe(new URL(page.url()).origin)
        expect(sent).toEqual([])
      },
    )
  })

  context("when another strength is chosen, with the keyboard", () => {
    it("takes the outdated result away, and makes a smaller one", async ({ page }) => {
      await add(page, await scan("scan.pdf"))
      await compress(page)
      const balanced = await downloaded(page, "scan-compressed.pdf")

      await page.getByRole("radio", { name: "Balanced" }).focus()
      await page.keyboard.press("ArrowDown")
      await expect(page.getByRole("radio", { name: "Smallest" })).toBeChecked()
      await expect(download(page)).toHaveCount(0)
      await compress(page)
      const strong = await downloaded(page, "scan-compressed.pdf")
      expect(strong.length).toBeLessThan(balanced.length)
    })
  })

  context("when a file can't be made smaller", () => {
    it("says so instead of giving it back", async ({ page, expectAccessible }) => {
      await add(page, await plain("letter.pdf"))
      await compress(page)
      await expect(page.getByText("can't be made clearly smaller this way")).toBeVisible()
      await expect(download(page)).toHaveCount(0)
      await page.getByText("Smallest", { exact: true }).click()
      await compress(page)
      await expect(page.getByText("Your original is as good as it gets.")).toBeVisible()
      await expect(download(page)).toHaveCount(0)
      await expectAccessible()
    })
  })

  context("when a file can't be used", () => {
    it("says why, and lets people pick another", async ({ page, expectAccessible }) => {
      const pdf = (name: string, text: string): Upload => ({
        name,
        mimeType: "application/pdf",
        buffer: Buffer.from(text),
      })
      await add(page, await plain("locked.pdf", "secret"))
      await expect(page.getByText("locked.pdf is protected with a password")).toBeVisible(patient)
      await expectAccessible()
      await add(page, pdf("fake.pdf", "not a PDF"))
      await expect(page.getByText("fake.pdf isn't a PDF")).toBeVisible()
      await expect(page.getByText("locked.pdf")).toHaveCount(0)
      await add(page, pdf("broken.pdf", "%PDF-1.7 cut"))
      await expect(page.getByText("broken.pdf is damaged")).toBeVisible(patient)
      await add(page, await scan("scan.pdf"))
      await compress(page)
      await expect(download(page)).toBeVisible()
    })
  })

  context("when a file is signed", () => {
    it("warns that the signature won't be valid", anyScreen, async ({ page }) => {
      await add(page, await signed("contract.pdf"))
      await expect(page.getByText("This file is signed.")).toBeVisible(patient)
      await expect(button(page, "Compress PDF")).toBeEnabled()
    })
  })

  context("when the engine can't be downloaded", () => {
    const isEngine = /\.wasm$/

    const addWithout = async (page: Page, file: Upload) => {
      await page.context().route(isEngine, (route) => route.abort())
      await add(page, file)
      await expect(page.getByText("couldn't be downloaded. Check your connection")).toBeVisible()
      await expect(button(page, `Remove ${file.name}`)).toBeVisible()
      await page.context().unroute(isEngine)
    }

    it("says so, keeps the file, and can try again", anyScreen, async ({ page }) => {
      await addWithout(page, await scan("scan.pdf"))
      await compress(page)
      await expect(download(page)).toBeVisible(patient)
    })

    it("still warns about a signature before it compresses", anyScreen, async ({ page }) => {
      await addWithout(page, await scan("contract.pdf", { isSigned: true }))
      await compress(page)
      await expect(page.getByText("This file is signed.")).toBeVisible(patient)
      await expect(download(page)).toHaveCount(0)
      await compress(page)
      await expect(download(page)).toBeVisible(patient)
    })
  })
})
