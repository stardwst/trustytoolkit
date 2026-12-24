import { readdirSync } from "node:fs"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Browser, Page } from "@playwright/test"

import { button, type Upload } from "./images.ts"
import { colorful, needy, plain } from "./needy-pdfs.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

/**
 * What a PDF needs besides pdf.js says something about it, such as its language. So whatever it holds,
 * the server is asked for the same.
 */
const data = "**/_astro/pdf-data*"

/** WebKit on a busy computer may take seconds to start pdf.js anew. */
const patient = { timeout: 20_000 }

type Tool = {
  path: string
  /** Does what it takes to see the page. */
  start?: (page: Page) => Promise<void>
  /** Where the drawn page is: a canvas, a picture, or a link to one. */
  drawn: string
  unloaded: string
  samples: Upload[]
}

const named = (name: string): Upload => needy.find((file) => file.name === `${name}.pdf`)!

const few = needy.filter(({ name }) => /^(?:arial|japanese|jpeg-2000)\.pdf$/.test(name))
const picker = {
  drawn: "li img",
  unloaded: "Some pages couldn't be shown. Check your connection and try again.",
}

const tools: Tool[] = [
  {
    path: "/pdf-to-jpg",
    start: (page) => button(page, "Convert to JPG").click(),
    drawn: "a[download]",
    unloaded: "The PDF couldn't be converted. Check your connection and try again.",
    samples: [...needy, ...colorful],
  },
  {
    path: "/pdf-to-png",
    start: (page) => button(page, "Convert to PNG").click(),
    drawn: "a[download]",
    unloaded: "The PDF couldn't be converted. Check your connection and try again.",
    samples: few,
  },
  {
    path: "/sign-pdf",
    drawn: "canvas[role=img]",
    unloaded: "This page couldn't be shown. Check your connection and try again.",
    samples: [...needy, ...colorful],
  },
  { path: "/split-pdf", ...picker, samples: [...needy, ...colorful] },
  // These share the page picker with Split PDF.
  { path: "/rotate-pdf", ...picker, samples: few },
  { path: "/delete-pdf-pages", ...picker, samples: few },
  { path: "/reorder-pdf-pages", ...picker, samples: few },
]

/** Files that no tool takes, and what the page says about them. */
const refused = async (): Promise<{ file: Upload; said: string }[]> => {
  const doc = await PDFDocument.create()
  doc.addPage([300, 200])
  await doc.encrypt({ userPassword: "secret", ownerPassword: "secret" })
  const upload = (name: string, buffer: Buffer) => ({ name, mimeType: "application/pdf", buffer })
  return [
    { file: upload("text.pdf", Buffer.from("Only text.")), said: "text.pdf isn't a PDF" },
    {
      file: upload("broken.pdf", Buffer.from("%PDF-1.7\nNothing of a PDF comes after this.")),
      said: "broken.pdf is damaged",
    },
    {
      file: upload("locked.pdf", Buffer.from(await doc.save())),
      said: "locked.pdf is protected with a password",
    },
  ]
}

const add = async (page: Page, { start }: Tool, file: Upload) => {
  await page.locator('input[type="file"]').setInputFiles(file)
  // Until then, the page still shows the PDF before it.
  await expect(button(page, `Remove ${file.name}`)).toBeVisible()
  await start?.(page)
}

/** Waits until the page of the PDF is there with something on it. */
const expectDrawn = (page: Page, { drawn }: Tool, name: string) =>
  expect
    .poll(
      () =>
        page.evaluate(async (selector) => {
          const found = document.querySelector(selector)
          if (found === null) return "nothing"
          const source =
            found instanceof HTMLAnchorElement
              ? await createImageBitmap(await (await fetch(found.href)).blob())
              : (found as HTMLImageElement | HTMLCanvasElement)
          if (source.width === 0) return "nothing"
          const canvas = new OffscreenCanvas(60, 40)
          const pen = canvas.getContext("2d")!
          pen.fillStyle = "white"
          pen.fillRect(0, 0, 60, 40)
          pen.drawImage(source, 0, 0, 60, 40)
          const { data: pixels } = pen.getImageData(0, 0, 60, 40)
          return pixels.some((value) => value < 200) ? "drawn" : "blank"
        }, drawn),
      { message: name, ...patient },
    )
    .toBe("drawn")

/** pdf.js's two scripts. The browser is told to load both before it reads the PDF, in no fixed order. */
const isPdfjs = (path: string) => /\/pdf\.(?:worker|renderer)\.min/.test(path)

/** All that the server is asked for because of a file, in order, on a page that has seen none yet. */
const requestsFor = async (
  browser: Browser,
  tool: Tool,
  use: (page: Page) => Promise<void>,
): Promise<string[]> => {
  const visit = await browser.newContext()
  const page = await visit.newPage()
  await openTool(page, tool.path)
  await page.waitForLoadState("networkidle")
  const asked: string[] = []
  visit.on("request", (request) => {
    const { protocol, pathname } = new URL(request.url())
    if (protocol !== "blob:" && protocol !== "data:") asked.push(pathname)
  })
  const loaded = visit.waitForEvent("requestfinished", (request) =>
    request.url().includes("/pdf-data"),
  )
  await use(page)
  await loaded
  await page.waitForLoadState("networkidle")
  await visit.close()
  const scripts = asked.filter(isPdfjs).toSorted()
  return asked.map((path) => (isPdfjs(path) ? (scripts.shift() ?? path) : path))
}

const requestsForPdf = (browser: Browser, tool: Tool, file: Upload) =>
  requestsFor(browser, tool, async (page) => {
    await add(page, tool, file)
    await expectDrawn(page, tool, file.name)
  })

// The snapshots of a trace stop Firefox for up to a second each while pdf.js draws.
it.use({ trace: { mode: "retain-on-failure", snapshots: false } })

describe("What a tool loads for a PDF", () => {
  for (const tool of tools) {
    context(`on ${tool.path}`, () => {
      it("is the same whatever the PDF holds", async ({ browser }) => {
        // Up to 14 PDFs, each on a new page.
        it.setTimeout(240_000)
        const expected = await requestsForPdf(browser, tool, plain)
        expect(expected.filter((path) => path.includes("/pdf-data"))).toHaveLength(1)
        for (const file of tool.samples) {
          // One after another, or the browser would run out of breath.
          // oxlint-disable-next-line no-await-in-loop
          expect(await requestsForPdf(browser, tool, file), file.name).toEqual(expected)
        }
      })

      it("is the same for a file that the tool can't use", async ({ browser }) => {
        it.slow()
        const expected = await requestsForPdf(browser, tool, plain)
        for (const { file, said } of await refused()) {
          // oxlint-disable-next-line no-await-in-loop
          const asked = await requestsFor(browser, tool, async (page) => {
            await page.locator('input[type="file"]').setInputFiles(file)
            await expect(page.getByText(said)).toBeVisible()
          })
          expect(asked, file.name).toEqual(expected)
        }
      })

      it("is nothing for a file that doesn't even call itself a PDF", async ({ page }) => {
        await openTool(page, tool.path)
        await page.waitForLoadState("networkidle")
        const asked: string[] = []
        page.context().on("request", (request) => asked.push(request.url()))
        await page
          .locator('input[type="file"]')
          .setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("Text") })
        await expect(page.getByText("a.txt")).toBeVisible()
        await page.waitForLoadState("networkidle")
        expect(asked).toEqual([])
      })

      it("doesn't hold up a PDF that needs none of it", async ({ page, context: visit }) => {
        let release = () => {}
        const held = new Promise<void>((resolve) => (release = resolve))
        let asked = 0
        await visit.route(data, async (route) => {
          asked += 1
          await held
          await route.continue()
        })
        await openTool(page, tool.path)
        await add(page, tool, plain)
        await expectDrawn(page, tool, "plain")
        expect(asked).toBe(1)
        release()
      })

      it("is missed by each PDF that needs it, says so, and comes with the next try", async ({
        page,
        context: visit,
        expectAccessible,
      }) => {
        it.slow()
        await visit.route(data, (route) => route.abort())
        await openTool(page, tool.path)
        for (const file of tool.samples.filter((each) => needy.includes(each))) {
          // One that needs nothing comes first each time, and takes the message away.
          // oxlint-disable-next-line no-await-in-loop
          await add(page, tool, plain)
          // oxlint-disable-next-line no-await-in-loop
          await expectDrawn(page, tool, `plain, before ${file.name}`)
          // oxlint-disable-next-line no-await-in-loop
          await expect(page.getByText(tool.unloaded)).toHaveCount(0)
          // oxlint-disable-next-line no-await-in-loop
          await add(page, tool, file)
          // oxlint-disable-next-line no-await-in-loop
          await expect(page.getByText(tool.unloaded), file.name).toBeVisible(patient)
          // Nothing wrong or empty stands behind the message, where nobody could read it.
          // oxlint-disable-next-line no-await-in-loop
          await expect(page.locator(tool.drawn), file.name).toBeHidden()
        }
        await expectAccessible()

        await visit.unroute(data)
        await (tool.start ? tool.start(page) : button(page, "Try again").click())
        await expectDrawn(page, tool, "the last")
        await expect(page.getByText(tool.unloaded)).toHaveCount(0)
      })

      it("is missed when the connection breaks off half way", async ({ page, context: visit }) => {
        await visit.route(data, async (route) => {
          const response = await route.fetch()
          const body = await response.body()
          await route.fulfill({ response, body: body.subarray(0, body.length / 2) })
        })
        await openTool(page, tool.path)
        await add(page, tool, named("japanese"))
        await expect(page.getByText(tool.unloaded)).toBeVisible(patient)
      })

      it("is asked for again with the next PDF, needed or not", async ({
        page,
        context: visit,
      }) => {
        let asked = 0
        let isOffline = true
        await visit.route(data, async (route) => {
          asked += 1
          await (isOffline ? route.abort() : route.continue())
        })
        await openTool(page, tool.path)
        await add(page, tool, plain)
        await expectDrawn(page, tool, "plain")
        const before = asked
        await add(page, tool, { ...plain, name: "again.pdf" })
        await expectDrawn(page, tool, "again")
        expect(asked).toBeGreaterThan(before)

        isOffline = false
        await add(page, tool, named("japanese"))
        await expectDrawn(page, tool, "japanese")
        const complete = asked
        await add(page, tool, named("arial"))
        await expectDrawn(page, tool, "arial")
        expect(asked).toBe(complete)
      })
    })
  }

  it("can't be asked for piece by piece", () => {
    const files = readdirSync(new URL("../dist/_astro", import.meta.url))
    expect(
      files.filter((name) => /\.(?:bcmap|pfb|ttf)$|^(?:jbig2|openjpeg|qcms)/.test(name)),
    ).toEqual([])
    expect(files.filter((name) => name.startsWith("pdf-data")).length).toBeGreaterThan(0)
  })
})
