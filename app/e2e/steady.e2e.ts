import { readFile } from "node:fs/promises"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Locator, Page } from "@playwright/test"

import { holdAnswers } from "./answers.ts"
import { button, draw, type Upload } from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

type Maker = (page: Page) => Promise<Upload>

const fixture =
  (path: string, name: string, mimeType: string): Maker =>
  async () => ({
    name,
    mimeType,
    buffer: await readFile(new URL(`../../image/fixtures/${path}`, import.meta.url)),
  })

const pdf =
  (pages: number): Maker =>
  async () => {
    const doc = await PDFDocument.create()
    for (let page = 0; page < pages; page += 1) doc.addPage([595, 842])
    const buffer = Buffer.from(await doc.save())
    return { name: "a.pdf", mimeType: "application/pdf", buffer }
  }

const size = { width: 600, height: 400 }
const jpg: Maker = (page) => draw(page, "a.jpg", size)
const png: Maker = (page) => draw(page, "a.png", size)
const webp = fixture("transparent.webp", "a.webp", "image/webp")
const heic = fixture("heic/arrow.heic", "a.heic", "image/heic")

/** The same file again, under another name. */
const again =
  (maker: Maker, name: string): Maker =>
  async (page) => ({ ...(await maker(page)), name })

const named = (name: string) => (page: Page) => button(page, name)
const link = (name: string) => (page: Page) => page.getByRole("link", { name, exact: true })
const text = (words: string) => (page: Page) => page.getByText(words).first()
/** The pages come first, and then their pictures. */
const picture = (page: Page) => page.getByRole("listitem").locator("img").first()

type Case = {
  slug: string
  files: Maker[]
  /** What the page shows once it knows the files, and not before. */
  known: (page: Page) => Locator
}

/**
 * Every tool that works on files, but for these:
 *
 * - `remove-photo-metadata` lists what it finds in a photo, and nobody knows before how much that is.
 * - `json-formatter` and `text-compare` take a file for a text, and show their result as it is typed.
 *
 * When a page in use was still centered, all failed here at the size of a computer or a phone, but for
 * `compress-image`, `compress-jpg`, `compress-png` and `pdf-to-png`. Those are taller than both screens, so
 * there is nothing to center. They did move in larger windows.
 */
const single: Case[] = [
  { slug: "compress-image", files: [jpg], known: named("Compress images") },
  { slug: "compress-jpg", files: [jpg], known: named("Compress JPGs") },
  { slug: "compress-pdf", files: [pdf(3)], known: named("Compress PDF") },
  { slug: "compress-png", files: [png], known: named("Compress PNGs") },
  { slug: "crop-image", files: [jpg], known: named("Crop image") },
  // The pages have to fill more than one row, as each can only be moved by those above it.
  { slug: "delete-pdf-pages", files: [pdf(20)], known: picture },
  { slug: "gif-maker", files: [jpg, again(jpg, "b.jpg")], known: named("Create GIF") },
  { slug: "heic-to-jpg", files: [heic], known: link("Download JPG") },
  { slug: "heic-to-png", files: [heic], known: link("Download PNG") },
  { slug: "image-color-picker", files: [jpg], known: named("Copy all") },
  { slug: "jpg-to-pdf", files: [jpg], known: named("Create PDF") },
  { slug: "jpg-to-png", files: [jpg], known: link("Download PNG") },
  // With a single file, it goes on to ask for another where it said that it is checking.
  { slug: "merge-pdf", files: [pdf(3), again(pdf(3), "b.pdf")], known: named("Merge PDFs") },
  { slug: "pdf-to-jpg", files: [pdf(3)], known: named("Convert to JPG") },
  { slug: "pdf-to-png", files: [pdf(3)], known: named("Convert to PNG") },
  { slug: "png-to-jpg", files: [png], known: link("Download JPG") },
  { slug: "png-to-pdf", files: [png], known: named("Create PDF") },
  { slug: "reorder-pdf-pages", files: [pdf(20)], known: picture },
  { slug: "resize-image", files: [jpg], known: text("600 × 400 pixels") },
  { slug: "rotate-pdf", files: [pdf(20)], known: picture },
  { slug: "sign-pdf", files: [pdf(3)], known: named("Add signature") },
  { slug: "split-pdf", files: [pdf(20)], known: picture },
  { slug: "webp-to-jpg", files: [webp], known: link("Download JPG") },
  { slug: "webp-to-pdf", files: [webp], known: named("Create PDF") },
  { slug: "webp-to-png", files: [webp], known: link("Download PNG") },
]

const three = (maker: Maker, type: string) => [
  maker,
  again(maker, `b.${type}`),
  again(maker, `c.${type}`),
]

/** The tools that convert each file at once, while the others still wait. */
const several: Case[] = (
  [
    // The second one brings a notice, when the first has already brought a choice.
    [
      "heic-to-jpg",
      [
        heic,
        fixture("heic/long-exif.heic", "b.heic", "image/heic"),
        fixture("heic/display-p3.heic", "c.heic", "image/heic"),
      ],
    ],
    ["heic-to-png", three(heic, "heic")],
    ["jpg-to-png", three(jpg, "jpg")],
    ["png-to-jpg", three(png, "png")],
    ["webp-to-jpg", three(webp, "webp")],
    ["webp-to-png", three(webp, "webp")],
  ] as const
).map(([slug, files]) => ({ slug, files: [...files], known: named("Download all as ZIP") }))

type Watch = { moves: Set<string>; compared: Set<string> }

/** From now on, compares where each control is with where it was when people could first press it. */
const watch = () => {
  const found: Watch = { moves: new Set(), compared: new Set() }
  const first = new Map<HTMLElement, { x: number; y: number }>()
  const look = () => {
    const controls = document.querySelectorAll<HTMLElement>(
      ".workspace :is(button, label, a, input, [role=button])",
    )
    const usable = [...controls].filter(
      (control) =>
        !control.matches(":disabled, :has(:disabled)") && control.getBoundingClientRect().width > 1,
    )
    for (const control of first.keys()) if (!usable.includes(control)) first.delete(control)
    for (const control of usable) {
      const box = control.getBoundingClientRect()
      const [x, y] = [box.x + scrollX, box.y + scrollY]
      const before = first.get(control)
      if (before === undefined) {
        first.set(control, { x, y })
        continue
      }
      const name = control.getAttribute("aria-label") ?? control.textContent
      const by = Math.round(Math.max(Math.abs(before.x - x), Math.abs(before.y - y)))
      found.compared.add(name)
      if (by > 3) found.moves.add(`${name} by ${by} px`)
    }
    requestAnimationFrame(look)
  }
  look()
  Object.assign(window, { watch: found })
}

const watched = (page: Page, part: keyof Watch): Promise<string[]> =>
  page.evaluate(`[...window.watch.${part}]`)

/** Draws the page a few more times, for what comes along with the last change. */
const rest = (page: Page) =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 20; frame += 1) {
      // Each frame comes after the last.
      // oxlint-disable-next-line no-await-in-loop
      await new Promise(requestAnimationFrame)
    }
  })

const staysInPlace = async (page: Page, { slug, files, known }: Case) => {
  const answers = await holdAnswers(page)
  await openTool(page, `/${slug}`)
  const uploads = await Promise.all(files.map((make) => make(page)))
  await page.locator('input[type="file"]').setInputFiles(uploads)
  await Promise.all(
    uploads.map(({ name }) => expect(button(page, `Remove ${name}`).first()).toBeVisible()),
  )
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(watch)

  // A HEIC photo takes long.
  const patient = { timeout: 40_000 }
  await expect.poll(answers.count, patient).toBeGreaterThan(0)
  await rest(page)
  await expect(known(page).and(page.locator(":enabled, a, p, img"))).toHaveCount(0)
  await answers.release()
  await expect(known(page)).toBeVisible(patient)
  await expect(known(page)).toBeEnabled(patient)
  await rest(page)

  expect(await watched(page, "moves")).toEqual([])
  expect(await watched(page, "compared")).toContain(`Remove ${uploads[0]?.name}`)
}

describe("a tool's page", () => {
  context("when a file has been looked at", () => {
    for (const one of single) {
      it(`leaves what people can press in its place in ${one.slug}`, async ({ page }) => {
        if (one.files.includes(heic)) it.slow()
        await staysInPlace(page, one)
      })
    }
  })

  context("when files are converted one after another", () => {
    for (const one of several) {
      it(`leaves what people can press in its place in ${one.slug}`, async ({ page }) => {
        if (one.files.includes(heic)) it.slow()
        await staysInPlace(page, one)
      })
    }
  })
})
