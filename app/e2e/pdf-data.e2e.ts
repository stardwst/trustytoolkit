import { readdirSync } from "node:fs"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Browser, Page } from "@playwright/test"

import { button, type Upload } from "./images.ts"
import { colorful, everything, mixed, needy, plain, torn, twice } from "./needy-pdfs.ts"
import { refuseWebAssembly, takeAway } from "./pictures.ts"
import { createSlowSite, type Seen } from "./slow-site.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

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
  /** What the page says while something for a PDF isn't there. */
  missing: string
  unsupported: string
  /** The script that reads files, and what the page says if it doesn't come. */
  reader: string
  unloaded: string
  /** Does what it takes to get the finished file, for a tool that doesn't need the pictures. */
  save?: (page: Page) => Promise<void>
  samples: Upload[]
}

const named = (name: string): Upload => needy.find((file) => file.name === `${name}.pdf`)!

/** One font, one character map and one decoder: pdf.js asks for each kind in another way. */
const few = needy.filter(({ name }) => /^(?:arial|japanese|jpeg-2000)\.pdf$/.test(name))
const picker = {
  drawn: "li img",
  missing:
    "Some pages can't be shown yet, as their fonts couldn't be loaded. Check your connection.",
  unsupported: "Some pages can't be shown, as this browser lacks something they need.",
  reader: "**/_astro/pdf.worker*",
  unloaded: "The pages couldn't be shown. Check your connection and try again.",
}
const converter = {
  drawn: "a[download]",
  missing:
    "This PDF can't be converted yet, as its fonts couldn't be loaded. Check your connection.",
  unsupported: "This PDF can't be converted, as this browser lacks something it needs.",
  reader: "**/_astro/worker-*",
  unloaded: "The tool couldn't be loaded. Check your connection and try again.",
}
const choosePage = (page: Page) =>
  page.getByRole("checkbox", { name: "Page 1", exact: true }).click()

const tools: Tool[] = [
  {
    path: "/pdf-to-jpg",
    start: (page) => button(page, "Convert to JPG").click(),
    ...converter,
    samples: [...needy, ...colorful],
  },
  {
    path: "/pdf-to-png",
    start: (page) => button(page, "Convert to PNG").click(),
    ...converter,
    samples: few,
  },
  {
    path: "/sign-pdf",
    drawn: "canvas[role=img]",
    missing:
      "This page can't be shown yet, as its fonts couldn't be loaded. Check your connection.",
    unsupported: "This page can't be shown, as this browser lacks something it needs.",
    reader: "**/_astro/pdf.worker*",
    unloaded: "The tool couldn't be loaded. Check your connection and try again.",
    samples: [...needy, ...colorful],
  },
  {
    path: "/split-pdf",
    ...picker,
    save: async (page) => {
      await choosePage(page)
      await button(page, "Split PDF").click()
    },
    samples: [...needy, ...colorful],
  },
  // These share the page picker with Split PDF.
  {
    path: "/rotate-pdf",
    ...picker,
    save: async (page) => {
      await button(page, "Turn right").click()
      await button(page, "Save rotated PDF").click()
    },
    samples: few,
  },
  {
    path: "/delete-pdf-pages",
    ...picker,
    save: async (page) => {
      await choosePage(page)
      await button(page, "Delete pages").click()
    },
    samples: few,
  },
  {
    path: "/reorder-pdf-pages",
    ...picker,
    save: async (page) => {
      await button(page, "Reverse order").click()
      await button(page, "Save PDF").click()
    },
    samples: few,
  },
]

/** What the page says, to everybody, once it has stopped trying. */
const stopped = "Fonts that some PDFs need couldn't be loaded. Check your connection and try again."
const loading = "Loading fonts…"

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
  /** How often the download fails first. */
  failures = 0,
): Promise<string[]> => {
  const visit = await browser.newContext()
  let left = failures
  if (failures > 0) {
    await visit.route(data, async (route) => {
      left -= 1
      await (left < 0 ? route.continue() : route.abort())
    })
  }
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

/** Keeps the page from its second try, which would come by itself after 2 to 2.5 seconds. */
const holdFirstPause = (page: Page) =>
  page.addInitScript(() => {
    const own = globalThis.setTimeout
    const held = (run: TimerHandler, time?: number, ...rest: unknown[]) => {
      const isFirst = !Reflect.has(globalThis, "isPausing")
      if (!isFirst || time === undefined || time < 2_000 || time > 2_500) {
        return own(run, time, ...rest)
      }
      Object.assign(globalThis, { isPausing: true })
      return 0
    }
    Object.assign(globalThis, { setTimeout: held })
  })

describe("What a tool loads for a PDF", () => {
  for (const tool of tools) {
    context(`on ${tool.path}`, () => {
      context("on any screen", () => {
        // Not a gap: desktop Chromium, Firefox and Safari run all of these. The two phone projects have
        // the same engines and code, and only another screen.
        it.skip(({ isMobile }) => isMobile, "What is asked for doesn't depend on the screen.")

        it("is the same for the first PDF, whatever it holds", async ({ browser }) => {
          it.slow()
          const [expected, asked] = await Promise.all(
            [plain, await everything()].map((file) => requestsForPdf(browser, tool, file)),
          )
          expect(expected?.filter((path) => path.includes("/pdf-data"))).toHaveLength(1)
          expect(asked).toEqual(expected)
        })

        it("is the same for each PDF after it, and draws them all", async ({
          page,
          context: visit,
        }) => {
          it.slow()
          const asked: string[] = []
          visit.on("request", (request) => {
            const { protocol, pathname } = new URL(request.url())
            if (protocol !== "blob:" && protocol !== "data:") asked.push(pathname)
          })
          const requestsHere = async (file: Upload) => {
            asked.length = 0
            await add(page, tool, file)
            await expectDrawn(page, tool, file.name)
            return asked.toSorted()
          }
          // PDF to JPG starts afresh after ten PDFs, whatever they hold.
          for (const samples of [tool.samples.slice(0, 7), tool.samples.slice(7)].filter(
            ([first]) => first,
          )) {
            // Each has to be gone before the next one comes.
            /* oxlint-disable no-await-in-loop */
            await openTool(page, tool.path)
            const loaded = visit.waitForEvent("requestfinished", (request) =>
              request.url().includes("/pdf-data"),
            )
            await requestsHere(plain)
            // The page may be drawn before the download begins, which would then count for the next PDF.
            await loaded
            expect(asked.filter((path) => path.includes("/pdf-data"))).toHaveLength(1)
            const expected = await requestsHere({ ...plain, name: "again.pdf" })
            expect(expected.filter((path) => path.includes("/pdf-data"))).toEqual([])
            for (const file of samples)
              expect(await requestsHere(file), file.name).toEqual(expected)
            /* oxlint-enable no-await-in-loop */
          }
        })

        it("is the same for a file that the tool can't use", async ({ browser }) => {
          it.slow()
          const files = await refused()
          const [expected, ...rest] = await Promise.all([
            requestsForPdf(browser, tool, plain),
            ...files.map(({ file, said }) =>
              requestsFor(browser, tool, async (page) => {
                await page.locator('input[type="file"]').setInputFiles(file)
                await expect(page.getByText(said)).toBeVisible(patient)
              }),
            ),
          ])
          rest.forEach((asked, index) => expect(asked, files[index]?.file.name).toEqual(expected))
        })

        it("is the same after a failed download, and comes by itself", async ({ browser }) => {
          it.slow()
          const after = (file: Upload) =>
            requestsFor(
              browser,
              tool,
              async (page) => {
                const again = page
                  .context()
                  .waitForEvent("requestfinished", (request) => request.url().includes("/pdf-data"))
                await add(page, tool, file)
                if (file === plain) await expectDrawn(page, tool, file.name)
                else await expect(page.getByText(tool.missing), file.name).toBeVisible(patient)
                await again
                await expectDrawn(page, tool, file.name)
                await expect(page.getByText(tool.missing)).toHaveCount(0)
              },
              1,
            )
          const [expected, asked] = await Promise.all([plain, await everything()].map(after))
          expect(expected?.filter((path) => path.includes("/pdf-data"))).toHaveLength(2)
          // For a decoder, pdf.js would load a script instead.
          expect(asked).toEqual(expected)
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
          await expect.poll(() => asked).toBe(1)
          // Another PDF takes its place, and later one more, and the download goes on.
          await add(page, tool, named("arial"))
          await add(page, tool, named("japanese"))
          release()
          await expectDrawn(page, tool, "japanese")
          expect(asked).toBe(1)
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
          await holdFirstPause(page)
          await openTool(page, tool.path)
          await add(page, tool, plain)
          await expectDrawn(page, tool, "plain")
          // Before that, the try isn't over, and the next PDF has no reason for another.
          await page.waitForFunction(() => Reflect.get(globalThis, "isPausing") === true)
          expect(asked).toBe(1)
          await add(page, tool, { ...plain, name: "again.pdf" })
          await expectDrawn(page, tool, "again")
          await expect.poll(() => asked).toBeGreaterThan(1)

          isOffline = false
          await add(page, tool, named("japanese"))
          await expectDrawn(page, tool, "japanese")
          const complete = asked
          await add(page, tool, named("arial"))
          await expectDrawn(page, tool, "arial")
          expect(asked).toBe(complete)
        })

        it("is said to load only if the PDF waits for it, and only as long", async ({
          page,
          context: visit,
        }) => {
          let settle = (_isThere: boolean) => {}
          const settled = new Promise<boolean>((resolve) => (settle = resolve))
          await visit.route(data, async (route) => {
            await ((await settled) ? route.continue() : route.abort())
          })
          await openTool(page, tool.path)
          await add(page, tool, named("japanese"))
          await expect(page.getByText(loading)).toBeVisible(patient)
          // What the PDF before it waited for is not its business.
          await add(page, tool, plain)
          await expect(page.getByText(loading)).toHaveCount(0)
          settle(false)
          await expectDrawn(page, tool, "plain")
          // Longer than the page waits before it says something.
          await page.waitForTimeout(1_000)
          await expect(page.getByText(loading)).toHaveCount(0)
          await expect(page.getByText(tool.missing)).toHaveCount(0)
        })

        it("can be asked for by everybody once the page has stopped trying", async ({
          page,
          context: visit,
        }) => {
          let asked = 0
          let isGone = true
          await visit.route(data, async (route) => {
            asked += 1
            await (isGone ? route.fulfill({ status: 404 }) : route.continue())
          })
          await openTool(page, tool.path)
          await add(page, tool, plain)
          await expect(page.getByText(stopped)).toBeVisible(patient)
          await expectDrawn(page, tool, "plain")
          // The first pause would be two seconds.
          await page.waitForTimeout(3_500)
          expect(asked).toBe(1)
          isGone = false
          await button(page, "Try again").click()
          await expect(page.getByText(stopped)).toHaveCount(0)
          await expect(button(page, "Try again")).toHaveCount(0)
          await add(page, tool, named("japanese"))
          await expectDrawn(page, tool, "japanese")
          expect(asked).toBe(2)
        })

        it("comes after pdf.js, which people can load again if it didn't come", async ({
          page,
          context: visit,
        }) => {
          let asked = 0
          visit.on("request", (request) => (asked += Number(request.url().includes("/pdf-data"))))
          await visit.route(tool.reader, (route) => route.abort())
          await openTool(page, tool.path)
          await page.locator('input[type="file"]').setInputFiles(named("arial"))
          await expect(page.getByText(tool.unloaded)).toBeVisible(patient)
          expect(asked).toBe(0)
          await visit.unroute(tool.reader)
          await button(page, "Try again").click()
          await expect(page.getByText(tool.unloaded)).toHaveCount(0, patient)
          await tool.start?.(page)
          await expectDrawn(page, tool, "arial")
          expect(asked).toBe(1)
        })

        it("isn't asked for by a browser that can't unpack it, which says so", async ({ page }) => {
          const asked: string[] = []
          page.context().on("request", (request) => asked.push(request.url()))
          await takeAway(page, "DecompressionStream")
          await openTool(page, tool.path)
          await add(page, tool, plain)
          await expectDrawn(page, tool, "plain")
          await add(page, tool, named("japanese"))
          await expect(page.getByText(tool.unsupported)).toBeVisible(patient)
          await expect(page.getByText("Check your connection")).toHaveCount(0)
          expect(asked.filter((url) => url.includes("/pdf-data"))).toEqual([])
        })

        it("isn't blamed on the connection if the browser refuses WebAssembly", async ({
          page,
        }) => {
          const asked: string[] = []
          page.context().on("request", (request) => asked.push(request.url()))
          await refuseWebAssembly(page)
          await openTool(page, tool.path)
          await add(page, tool, named("jpeg-2000"))
          await expect(page.getByText(tool.unsupported)).toBeVisible(patient)
          // pdf.js has scripts that do the same, and their names would tell what the PDF holds.
          expect(asked.filter((url) => url.includes("fallback"))).toEqual([])
        })
      })

      it("is missed by each PDF that needs it, says so, and comes by itself", async ({
        page,
        context: visit,
        expectAccessible,
        isMobile,
      }) => {
        it.slow()
        await visit.route(data, (route) => route.abort())
        await openTool(page, tool.path)
        for (const file of (isMobile ? few : tool.samples).filter((each) => needy.includes(each))) {
          // One that needs nothing comes first each time, and takes the message away.
          // oxlint-disable-next-line no-await-in-loop
          await add(page, tool, plain)
          // oxlint-disable-next-line no-await-in-loop
          await expectDrawn(page, tool, `plain, before ${file.name}`)
          // oxlint-disable-next-line no-await-in-loop
          await expect(page.getByText(tool.missing)).toHaveCount(0)
          // oxlint-disable-next-line no-await-in-loop
          await add(page, tool, file)
          // oxlint-disable-next-line no-await-in-loop
          await expect(page.getByText(tool.missing), file.name).toBeVisible(patient)
          // Nothing wrong or empty stands behind the message, where nobody could read it.
          // oxlint-disable-next-line no-await-in-loop
          await expect(page.locator(tool.drawn), file.name).toBeHidden()
        }
        await expectAccessible()

        // It would tell the server which PDFs need something.
        await expect(button(page, "Try again")).toHaveCount(0)

        await visit.unroute(data)
        await expectDrawn(page, tool, "the last")
        await expect(page.getByText(tool.missing)).toHaveCount(0)
      })

      it(
        "is missed when the connection breaks off half way",
        anyScreen,
        async ({ page, context: visit }) => {
          await visit.route(data, async (route) => {
            const response = await route.fetch()
            const body = await response.body()
            await route.fulfill({ response, body: body.subarray(0, body.length / 2) })
          })
          await openTool(page, tool.path)
          await add(page, tool, named("japanese"))
          await expect(page.getByText(tool.missing)).toBeVisible(patient)
        },
      )

      const { save } = tool
      if (save) {
        it("isn't needed to save the file", anyScreen, async ({ page, context: visit }) => {
          await visit.route(data, (route) => route.abort())
          await openTool(page, tool.path)
          await add(page, tool, await twice(named("japanese")))
          await expect(page.getByText(tool.missing)).toBeVisible(patient)
          await save(page)
          await expect(page.getByRole("link", { name: "Download" })).toBeVisible()
          await expect(page.getByText(tool.missing)).toBeVisible()
        })
      }
    })
  }

  it("comes whole, and once, even if a page can't be drawn meanwhile", async ({
    browser,
    baseURL,
    isMobile,
  }) => {
    it.skip(isMobile, "It doesn't depend on the screen.")
    it.slow()
    const tool = tools.find(({ path }) => path === "/pdf-to-jpg")!
    const isData = (path: string) => path.includes("/pdf-data")
    const seenFor = async (use: (page: Page) => Promise<void>): Promise<Seen[]> => {
      const site = await createSlowSite(baseURL!, isData, 500_000)
      const visit = await browser.newContext({ baseURL: site.url })
      const page = await visit.newPage()
      await openTool(page, tool.path)
      await use(page)
      const download = () => site.seen.find(({ path }) => isData(path))
      // It may begin after the page is drawn, and has to go on for long enough for this test to say
      // something.
      await expect.poll(() => download()?.isComplete).toBe(false)
      const second = { ...plain, name: "second.pdf" }
      await add(page, tool, second)
      await expectDrawn(page, tool, "second")
      await expect.poll(() => download()?.isComplete, patient).toBe(true)
      await page.waitForLoadState("networkidle")
      await visit.close()
      site.close()
      return site.seen.toSorted((a, b) => (a.path < b.path ? -1 : 1))
    }
    const [expected, seen] = await Promise.all([
      seenFor(async (page) => {
        await add(page, tool, plain)
        await expectDrawn(page, tool, "plain")
      }),
      seenFor(async (page) => {
        await add(page, tool, await torn())
        await expect(page.getByText("Page 2 can't be drawn")).toBeVisible(patient)
      }),
    ])
    expect(expected?.filter(({ path }) => isData(path))).toHaveLength(1)
    expect(seen).toEqual(expected)
  })

  for (const tool of tools.filter(({ path }) => /sign|split/.test(path))) {
    it(`is missed only by the page that needs it (${tool.path})`, async ({
      page,
      context: visit,
      isMobile,
    }) => {
      it.skip(isMobile, "It doesn't depend on the screen.")
      await visit.route(data, (route) => route.abort())
      await openTool(page, tool.path)
      await add(page, tool, await mixed(named("times")))
      await expect(page.getByText(tool.missing)).toBeVisible(patient)
      if (tool.path === "/sign-pdf") {
        await button(page, "Next page").click()
        await expect(page.getByText(tool.missing)).toHaveCount(0)
      }
      await expectDrawn(page, tool, "page 2")
      await expect(page.locator(tool.drawn)).toHaveCount(1)
    })
  }

  it("is given up when nothing of it comes for long, and asked for again", async ({
    page,
    context: visit,
    isMobile,
  }) => {
    it.skip(isMobile, "It doesn't depend on the screen.")
    it.slow()
    let asked = 0
    await visit.route(data, async (route) => {
      asked += 1
      if (asked > 1) await route.continue()
    })
    const tool = tools.find(({ path }) => path === "/split-pdf")!
    await openTool(page, tool.path)
    await add(page, tool, named("japanese"))
    await expect(page.getByText(loading)).toBeVisible(patient)
    await expect(page.getByText(tool.missing)).toBeVisible(patient)
    await expect(page.getByText(loading)).toHaveCount(0)
    await expectDrawn(page, tool, "japanese")
    expect(asked).toBe(2)
  })

  for (const file of [plain, named("japanese")]) {
    it(`is asked for eight times, and then by a button for everybody (${file.name})`, async ({
      page,
      context: visit,
      isMobile,
    }) => {
      it.skip(isMobile, "It doesn't depend on the screen.")
      let asked = 0
      await visit.route(data, async (route) => {
        asked += 1
        await route.abort()
      })
      // The last pause alone takes five minutes.
      await page.clock.install()
      const tool = tools.find(({ path }) => path === "/split-pdf")!
      await openTool(page, tool.path)
      await add(page, tool, file)
      const triedAgain = button(page, "Try again")
      for (const [index, pause] of [2, 5, 15, 30, 60, 120, 300].entries()) {
        const tries = index + 1
        // One pause after the other.
        /* oxlint-disable no-await-in-loop */
        await expect.poll(() => asked, patient).toBe(tries)
        await expect(triedAgain).toHaveCount(0)
        // It begins only once the page knows that the try has failed, so this may come too early.
        await expect
          .poll(
            async () => {
              // Each pause is up to a quarter longer, by chance.
              await page.clock.fastForward(pause * 1_250)
              return asked
            },
            { ...patient, intervals: [500] },
          )
          .toBeGreaterThan(tries)
        /* oxlint-enable no-await-in-loop */
      }
      await expect(page.getByText(stopped)).toBeVisible(patient)
      await page.clock.fastForward("30:00")
      // Time for a request that must not come.
      await page.waitForTimeout(500)
      expect(asked).toBe(8)
      await visit.unroute(data)
      await triedAgain.click()
      await expect(page.getByText(stopped)).toHaveCount(0)
      await expectDrawn(page, tool, file.name)
    })
  }

  it("isn't asked for by a page that nobody sees, until somebody does", async ({
    page,
    context: visit,
    isMobile,
  }) => {
    it.skip(isMobile, "It doesn't depend on the screen.")
    let asked = 0
    await visit.route(data, async (route) => {
      asked += 1
      await route.abort()
    })
    await openTool(page, "/split-pdf")
    const turn = (isHidden: boolean) =>
      page.evaluate((is) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => is })
        document.dispatchEvent(new Event("visibilitychange"))
      }, isHidden)
    await turn(true)
    await add(
      page,
      tools.find(({ path }) => path === "/split-pdf")!,
      plain,
    )
    await expect.poll(() => asked, patient).toBe(1)
    // The next try would come after two seconds.
    await page.waitForTimeout(3_000)
    expect(asked).toBe(1)
    await turn(false)
    await expect.poll(() => asked).toBe(2)
  })

  it("can't be asked for piece by piece", anyScreen, () => {
    const files = readdirSync(new URL("../dist/_astro", import.meta.url))
    expect(
      files.filter((name) => /\.(?:bcmap|pfb|ttf)$|^(?:jbig2|openjpeg|qcms)/.test(name)),
    ).toEqual([])
    expect(files.filter((name) => name.startsWith("pdf-data")).length).toBeGreaterThan(0)
  })
})
