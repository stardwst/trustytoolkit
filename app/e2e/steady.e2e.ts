import { readFile } from "node:fs/promises"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { draw, type Upload } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

/** An ordinary file, as small as it can be. */
const makers = {
  pdf: async (): Promise<Upload> => {
    const doc = await PDFDocument.create()
    for (let page = 0; page < 3; page += 1) doc.addPage([595, 842])
    const buffer = Buffer.from(await doc.save())
    return { name: "a.pdf", mimeType: "application/pdf", buffer }
  },
  jpg: (page: Page) => draw(page, "a.jpg", { width: 600, height: 400 }),
  png: (page: Page) => draw(page, "a.png", { width: 600, height: 400 }),
  heic: async (): Promise<Upload> => {
    const path = "../../image/fixtures/heic/arrow.heic"
    const buffer = await readFile(new URL(path, import.meta.url))
    return { name: "a.heic", mimeType: "image/heic", buffer }
  },
  webp: async (): Promise<Upload> => {
    const path = "../../image/fixtures/transparent.webp"
    const buffer = await readFile(new URL(path, import.meta.url))
    return { name: "a.webp", mimeType: "image/webp", buffer }
  },
}

const tools: [slug: string, kind: keyof typeof makers][] = [
  ["compress-image", "jpg"],
  ["compress-jpg", "jpg"],
  ["compress-pdf", "pdf"],
  ["compress-png", "png"],
  ["crop-image", "jpg"],
  ["delete-pdf-pages", "pdf"],
  ["gif-maker", "jpg"],
  ["heic-to-jpg", "heic"],
  ["heic-to-png", "heic"],
  ["image-color-picker", "jpg"],
  ["jpg-to-pdf", "jpg"],
  ["jpg-to-png", "jpg"],
  ["merge-pdf", "pdf"],
  ["pdf-to-jpg", "pdf"],
  ["pdf-to-png", "pdf"],
  ["png-to-jpg", "png"],
  ["png-to-pdf", "png"],
  ["reorder-pdf-pages", "pdf"],
  ["resize-image", "jpg"],
  ["rotate-pdf", "pdf"],
  ["sign-pdf", "pdf"],
  ["split-pdf", "pdf"],
  ["webp-to-jpg", "webp"],
  ["webp-to-pdf", "webp"],
  ["webp-to-png", "webp"],
]

type Watch = { release: () => void; moves: () => string[] }

/** Keeps what the workers answer until `release`, and then notes each control that moves. */
const watch = () => {
  const held: (() => void)[] = []
  let isOpen = false
  const listen = Worker.prototype.addEventListener
  Worker.prototype.addEventListener = function (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) {
    const later = (event: Event) => {
      const answer = () => typeof listener === "function" && listener.call(this, event)
      if (isOpen) answer()
      else held.push(answer)
    }
    listen.call(this, type, type === "message" ? later : listener, options)
  }

  const places = () =>
    new Map(
      [...document.querySelectorAll<HTMLElement>(".workspace :is(button, label, a, [role=button])")]
        .filter((control) => !control.matches(":disabled, :has(:disabled)"))
        .map((control) => [control, control.getBoundingClientRect()] as const)
        .filter(([, { width }]) => width > 1),
    )
  const moves = new Set<string>()
  const release = () => {
    const before = places()
    const look = () => {
      for (const [control, { x, y }] of places()) {
        const first = before.get(control)
        if (first === undefined) continue
        const by = Math.max(Math.abs(first.x - x), Math.abs(first.y - y))
        const name = control.getAttribute("aria-label") ?? control.textContent
        if (by > 3) moves.add(`${name} by ${Math.round(by)} px`)
      }
      requestAnimationFrame(look)
    }
    look()
    isOpen = true
    for (const answer of held.splice(0)) answer()
  }
  Object.assign(window, { watch: { release, moves: () => [...moves] } satisfies Watch })
}

const watched = <Result>(page: Page, ask: (watch: Watch) => Result) =>
  page.evaluate(`(${ask.toString()})(window.watch)`) as Promise<Result>

describe("a tool's page", () => {
  // Tall enough for a page in its middle to move. On a phone, most of them fill the screen.
  it.use({ viewport: { width: 1440, height: 900 } })

  context("when a file has been looked at", anyScreen, () => {
    for (const [slug, kind] of tools) {
      it(`leaves what people can press in its place in ${slug}`, async ({ page }) => {
        if (kind === "heic") it.slow()
        await page.addInitScript(watch)
        await openTool(page, `/${slug}`)
        const file = await makers[kind](page)
        // With a single file, it goes on to ask for another where it said that it is checking.
        await page
          .locator('input[type="file"]')
          .setInputFiles(slug === "merge-pdf" ? [file, { ...file, name: "b.pdf" }] : [file])
        await expect(
          page.getByRole("button", { name: `Remove ${file.name}` }).first(),
        ).toBeVisible()
        await page.evaluate(() => document.fonts.ready)

        await watched(page, ({ release }) => release())
        // Some convert a file at once, and a HEIC photo takes long.
        await expect(page.getByRole("progressbar")).toHaveCount(0, { timeout: 40_000 })
        // What comes when a tool is ready differs, and so does when: the pictures of pages are last.
        await page.waitForTimeout(1500)
        expect(await watched(page, ({ moves }) => moves())).toEqual([])
      })
    }
  })
})
