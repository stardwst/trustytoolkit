import { execFileSync, spawnSync } from "node:child_process"
import { readFile, rm, writeFile } from "node:fs/promises"

import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFString,
  StandardFonts,
} from "@cantoo/pdf-lib"
import type { Locator, Page } from "@playwright/test"

import { fontsAskedFor, withCommonFonts } from "./fonts.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

type Upload = { name: string; mimeType: string; buffer: Buffer }

const upload = async (name: string, doc: PDFDocument): Promise<Upload> => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from(await doc.save()),
})

/** Pages of 600 by 800 points, each with a place to sign and one for the date. */
const lease = async (pages = 1): Promise<PDFDocument> => {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  Array.from({ length: pages }, () => doc.addPage([600, 800])).forEach((page) => {
    page.drawText("Lease agreement", { x: 60, y: 720, size: 20, font })
    page.drawText("Signature:", { x: 60, y: 200, size: 12, font })
    page.drawText("Date:", { x: 360, y: 200, size: 12, font })
  })
  return doc
}

const choose = (page: Page, ...files: Upload[]) =>
  page.locator('input[type="file"]').setInputFiles(files)

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

const centerOf = async (target: Locator): Promise<[number, number]> => {
  const box = await target.boundingBox()
  if (box === null) throw new Error("It isn't on the screen.")
  return [box.x + box.width / 2, box.y + box.height / 2]
}

const drag = async (page: Page, target: Locator, x: number, y: number) => {
  const [fromX, fromY] = await centerOf(target)
  await page.mouse.move(fromX, fromY)
  await page.mouse.down()
  await page.mouse.move(fromX + x, fromY + y, { steps: 5 })
  await page.mouse.up()
}

const nameField = (page: Page) => page.getByRole("textbox", { name: "Or type your name" })

const typeSignature = async (page: Page, name = "Ann Lee") => {
  await nameField(page).fill(name)
  await button(page, "Use signature").click()
}

const chooseLine = async (page: Page, line: string) => {
  await page.getByRole("combobox", { name: "Put it by a line of text" }).click()
  await page.getByRole("option", { name: line, exact: true }).click()
}

type Placed = { left: number; bottom: number }

/** Where signatures and dates are on each page of a PDF, by the matrix each is drawn with. */
const placedIn = (doc: PDFDocument): Placed[][] =>
  doc.getPages().map(({ node }) => {
    const contents = node.lookupMaybe(PDFName.of("Contents"), PDFArray)
    const code = (contents?.asArray() ?? [])
      .map((_, index) => contents?.lookup(index))
      .filter((stream) => stream instanceof PDFRawStream)
      .map((stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"))
      .join("\n")
    return [...code.matchAll(/q\s+([-\d. ]+) cm\s+\/Signature\S* Do/g)].map(([, matrix = ""]) => {
      const [, , , , left = 0, bottom = 0] = matrix.split(" ").map(Number)
      return { left, bottom }
    })
  })

/** What the page asks the server for, from now on. */
const requestsFrom = (page: Page): string[] => {
  const asked: string[] = []
  page.on("request", (request) => asked.push(new URL(request.url()).pathname))
  return asked
}

/** The names of all that isn't a program. */
const fontsIn = (paths: string[]): string[] =>
  paths
    .filter((path) => !path.endsWith(".js"))
    .map((path) => path.replace(/^\/_astro\/|\..*/g, ""))
    .toSorted()

const handwriting = ["caveat-cyrillic", "caveat-cyrillic-ext", "caveat-latin", "caveat-latin-ext"]

/** Where each line or curve of some SVG path data ends. */
const pointsOf = (path: string): number[][] =>
  [...path.matchAll(/[MLQC]([^MLQCZ]*)/g)].map(([, values = ""]) =>
    (values.match(/-?\d+(?:\.\d+)?/g) ?? []).slice(-2).map(Number),
  )

/** The same for each outline of the first signature on the first page. */
const outlinesIn = (doc: PDFDocument): number[][][] => {
  const drawings = doc.getPage(0).node.Resources()?.lookup(PDFName.of("XObject"), PDFDict)
  const key = drawings?.keys().find((name) => name.asString().startsWith("/Signature"))
  const drawing = key && drawings?.lookup(key)
  if (!(drawing instanceof PDFRawStream)) throw new Error("There is no signature.")
  const code = Buffer.from(decodePDFRawStream(drawing).decode()).toString("latin1")
  return code
    .split(/^f$/m)
    .map((outline) =>
      [...outline.matchAll(/(\S+) (\S+) [mlc]$/gm)].map(([, x, y]) => [Number(x), Number(y)]),
    )
    .filter((points) => points.length > 0)
}

const signed = async (page: Page, name = "Lease-signed.pdf") => {
  await button(page, "Sign PDF").click()
  await expect(page.getByText("Your PDF is ready.")).toBeVisible()
  const download = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe(name)
  const bytes = await readFile(await file.path())
  return { bytes, doc: await PDFDocument.load(bytes) }
}

/** A file that pdf-lib didn't write, with one of the things that other writers make. */
const fixture = async (name: string): Promise<Upload> => ({
  name: `${name}.pdf`,
  mimeType: "application/pdf",
  buffer: await readFile(new URL(`../../tools/sign-pdf/fixtures/${name}.pdf`, import.meta.url)),
})

/**
 * Poppler, a reader that had no part in making the signed file. Not everyone who runs these tests has
 * it, but CI does. If it is ever missing there, the tests that need it fail instead of being skipped.
 */
const usesPoppler = Boolean(process.env.CI) || spawnSync("pdftoppm", ["-v"]).error === undefined

type Point = { x: number; y: number }

/** The first page as Poppler draws it, one pixel for each point. */
const render = async (bytes: Uint8Array, path: string) => {
  await writeFile(`${path}.pdf`, bytes)
  execFileSync("pdftoppm", ["-q", "-r", "72", "-f", "1", "-singlefile", `${path}.pdf`, path])
  const image = await readFile(`${path}.ppm`)
  const [header = "", width = "", height = ""] =
    /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(image.toString("latin1", 0, 40)) ?? []
  const pixels = image.subarray(header.length)
  return { width: Number(width), height: Number(height), pixels }
}

type Render = Awaited<ReturnType<typeof render>>

/** The pixels in the dark blue of the signature's ink. */
const inkIn = ({ width, height, pixels }: Render): Point[] =>
  Array.from({ length: width * height }, (_, at) => at)
    .filter((at) => (pixels[at * 3 + 2] ?? 0) - (pixels[at * 3] ?? 0) > 30)
    .map((at) => ({ x: at % width, y: Math.floor(at / width) }))

const boundsOf = (points: Point[]) => {
  const across = points.map(({ x }) => x)
  const down = points.map(({ y }) => y)
  const [left, top] = [Math.min(...across), Math.min(...down)]
  return { left, top, right: Math.max(...across) + 1, bottom: Math.max(...down) + 1 }
}

/** Where the preview shows a signature, in points from the top left of a page 600 points wide. */
const shown = async (page: Page, name = "Signature 1") => {
  const sheet = await page.getByRole("img", { name: /^Page 1 of/ }).boundingBox()
  const box = await button(page, name).locator("svg").boundingBox()
  if (sheet === null || box === null) throw new Error("It isn't on the screen.")
  const scale = 600 / sheet.width
  const left = (box.x - sheet.x) * scale
  const top = (box.y - sheet.y) * scale
  return { left, top, right: left + box.width * scale, bottom: top + box.height * scale }
}

describe("Sign PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/sign-pdf")
  })

  it("says that it isn't a digital signature", async ({ page }) => {
    await expect(page.getByText("It isn't a certificate-based digital signature")).toBeVisible()
  })

  context("when a PDF has opened, and can be signed from now on", () => {
    it("shows the button for that in its colors at once, readable", async ({ page }) => {
      const adding = button(page, "Add signature")
      await page.evaluate(() => {
        const looks = new Set<string>()
        Object.assign(globalThis, { looks })
        const look = () => {
          const found = [...document.querySelectorAll<HTMLButtonElement>("button:enabled")].find(
            ({ textContent }) => textContent === "Add signature",
          )
          if (found) {
            const { color, backgroundColor } = getComputedStyle(found)
            looks.add(`${color} on ${backgroundColor}`)
          }
          requestAnimationFrame(look)
        }
        look()
      })
      await choose(page, await upload("Lease.pdf", await lease()))
      await expect(adding).toBeEnabled()
      await expect(adding).toHaveCSS("background-color", "rgb(0, 101, 95)")
      // The first frame with it may still be on its way. Whatever a frame has shown stays in the list.
      const looks = () => page.evaluate(() => [...Reflect.get(globalThis, "looks")])
      await expect.poll(looks).toEqual(["rgb(255, 255, 255) on rgb(0, 101, 95)"])
    })
  })

  context("when a person draws their signature", () => {
    it("puts it on the page where they drag it", async ({ page, expectAccessible }) => {
      const file = await upload("Lease.pdf", await lease())
      await choose(page, file)
      await button(page, "Add signature").click()
      await expect(page.getByRole("dialog", { name: "Your signature" })).toBeVisible()
      await expect(button(page, "Use signature")).toBeDisabled()
      const pad = page.getByRole("img", { name: "Area to draw your signature in" })
      await drag(page, pad, 60, 20)
      await expect(button(page, "Use signature")).toBeEnabled()
      await expectAccessible()
      await button(page, "Use signature").click()

      const mark = button(page, "Signature 1")
      await expect(mark).toBeFocused()
      await expect(mark).toBeInViewport({ ratio: 1 })
      await expectAccessible()
      const [x, y] = await centerOf(mark)
      await drag(page, mark, -40, -50)
      const [movedX, movedY] = await centerOf(mark)
      expect(movedX).toBeCloseTo(x - 40, 0)
      expect(movedY).toBeCloseTo(y - 50, 0)

      const { bytes, doc } = await signed(page)
      expect(placedIn(doc)[0]).toHaveLength(1)
      // All that was there before is untouched.
      expect(bytes.subarray(0, file.buffer.length).equals(file.buffer)).toBe(true)
      await expectAccessible()
    })

    it("lets them take back a stroke", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      const pad = page.getByRole("img", { name: "Area to draw your signature in" })
      await drag(page, pad, 60, 20)
      await button(page, "Undo").click()
      await expect(button(page, "Use signature")).toBeDisabled()
    })
  })

  context("when a person uses a finger", () => {
    it("draws, and moves the signature, without scrolling the page", async ({
      page,
      browserName,
      isMobile,
    }) => {
      it.skip(!isMobile, "Only a phone has touch here.")
      it.skip(browserName !== "chromium", "Playwright can move a finger only in Chromium.")
      const session = await page.context().newCDPSession(page)
      const swipe = async (target: Locator, x: number, y: number) => {
        const [fromX, fromY] = await centerOf(target)
        const touch = (type: "touchStart" | "touchMove", share: number) =>
          session.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: [{ x: fromX + x * share, y: fromY + y * share }],
          })
        await touch("touchStart", 0)
        await touch("touchMove", 0.3)
        await touch("touchMove", 0.6)
        await touch("touchMove", 1)
        // The finger rests before it lifts. After a flick, the browser would ignore the next tap.
        await page.waitForTimeout(150)
        await touch("touchMove", 1)
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      }
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").tap()
      await swipe(page.getByRole("img", { name: "Area to draw your signature in" }), 80, 20)
      await button(page, "Use signature").tap()

      const mark = button(page, "Signature 1")
      const scrolled = await page.evaluate(() => window.scrollY)
      const [x, y] = await centerOf(mark)
      await swipe(mark, 50, -60)
      const [movedX, movedY] = await centerOf(mark)
      expect(movedX).toBeCloseTo(x + 50, 0)
      expect(movedY).toBeCloseTo(y - 60, 0)
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
    })
  })

  context("when a finger may land on the pad or the signature", () => {
    // What makes a browser leave the finger to the page. The test above sees that it works.
    it("tells every browser not to scroll from there", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      const pad = page.getByRole("img", { name: "Area to draw your signature in" })
      await expect(pad).toHaveCSS("touch-action", "none")
      await typeSignature(page)
      await expect(button(page, "Signature 1")).toHaveCSS("touch-action", "none")
    })
  })

  context("when a person uses only the keyboard", () => {
    it("lets them sign by what the page says", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      // It is there before it can be used, and a key press doesn't wait for that by itself.
      await expect(button(page, "Add signature")).toBeEnabled()
      await button(page, "Add signature").press("Enter")
      await page.getByRole("textbox", { name: "Or type your name" }).pressSequentially("Zoë Łęcka")
      await expect(button(page, "Use signature")).toBeEnabled()
      await page.keyboard.press("Enter")

      const mark = button(page, "Signature 1")
      await expect(mark).toBeFocused()
      const line = page.getByRole("combobox", { name: "Put it by a line of text" })
      await line.press("Enter")
      // It takes over the keyboard a moment after it has opened.
      await expect(page.getByRole("listbox")).toBeFocused()
      await page.keyboard.type("Sig")
      await page.keyboard.press("Enter")
      await expect(page.getByText(/Signature 1 is by “Signature:”/)).toBeAttached()

      const before = placedIn((await signed(page)).doc)[0]?.[0]
      await mark.press("Shift+ArrowRight")
      await mark.press("ArrowUp")
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      const after = placedIn((await signed(page)).doc)[0]?.[0]
      expect((after?.left ?? 0) - (before?.left ?? 0)).toBeCloseTo(20, 1)
      expect((after?.bottom ?? 0) - (before?.bottom ?? 0)).toBeCloseTo(2, 1)

      await mark.press("Delete")
      await expect(mark).toHaveCount(0)
      await expect(button(page, "Add signature")).toBeFocused()
      await expect(button(page, "Sign PDF")).toHaveCount(0)
    })
  })

  context("when a device is too slow to keep up with the person", () => {
    it("leaves the keyboard where they went after a choice", async ({ page }) => {
      await page.addInitScript(() => {
        const frame = globalThis.requestAnimationFrame
        globalThis.requestAnimationFrame = (callback) =>
          frame(() => void setTimeout(() => frame(callback), 150))
      })
      await openTool(page, "/sign-pdf")
      await choose(page, await upload("Lease.pdf", await lease(3)))
      await button(page, "Add date").click()
      const formats = page.getByRole("combobox", { name: "Date format" })
      await formats.click()
      await page.getByRole("option", { name: /^\d{4}-\d\d-\d\d$/ }).click()
      const field = page.getByRole("textbox", { name: "Page" })
      await field.click()
      // Long enough for the list to have taken it back.
      await page.waitForTimeout(700)
      await expect(field).toBeFocused()

      await formats.press("Enter")
      await expect(page.getByRole("listbox")).toBeFocused()
      await page.keyboard.press("Enter")
      await page.keyboard.press("Tab")
      await page.waitForTimeout(700)
      await expect(page.getByRole("combobox", { name: "Put it by a line of text" })).toBeFocused()
    })
  })

  context("when a contract uses the common fonts without bringing them along", () => {
    it("draws it with the site's own, and not with those of the device", async ({ page }) => {
      const fonts = fontsAskedFor(page)
      await choose(page, await withCommonFonts())
      await expect.poll(fonts).toEqual(["LiberationSans-Bold", "LiberationSans-Regular"])
    })
  })

  context("when a contract has several places to sign", () => {
    it("signs and dates each page that they choose", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease(3)))
      await button(page, "Add signature").click()
      await typeSignature(page)
      await chooseLine(page, "Signature:")
      await button(page, "Add date").click()
      await expect(button(page, "Date 1")).toBeFocused()
      await chooseLine(page, "Date:")
      const formats = page.getByRole("combobox", { name: "Date format" })
      await formats.click()
      await page.getByRole("option", { name: /^\d{4}-\d\d-\d\d$/ }).click()

      await page.getByRole("textbox", { name: "Page" }).fill("3")
      await expect(page.getByRole("img", { name: "Page 3 of 3" })).toBeVisible()
      await expect(button(page, "Signature 1")).toHaveCount(0)
      await button(page, "Add signature").click()
      await expect(button(page, "Signature 2")).toBeFocused()
      await expect(page.getByText("On pages: 1 and 3")).toBeVisible()

      const [first, second, third] = placedIn((await signed(page)).doc)
      expect(first).toHaveLength(2)
      expect(second).toEqual([])
      expect(third).toHaveLength(1)
    })
  })

  context("when a person opens the list of lines", () => {
    it("shows it in front of the buttons that stay in view", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      await typeSignature(page)
      const list = page.getByRole("combobox", { name: "Put it by a line of text" })
      // Leaves the list no room but where the buttons are.
      await list.evaluate((element) => element.scrollIntoView({ block: "center" }))
      await list.click()
      const options = page.getByRole("option")
      await expect(options.first()).toBeInViewport({ ratio: 1 })
      const covered = await options.evaluateAll((all) =>
        all.filter((option) => {
          const { x, y, width, height } = option.getBoundingClientRect()
          const top = document.elementFromPoint(x + width / 2, y + height / 2)
          return top !== null && !option.contains(top)
        }),
      )
      expect(covered).toHaveLength(0)
    })
  })

  context("when a person resizes a signature", () => {
    it("keeps its proportions", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      await typeSignature(page)
      const drawing = button(page, "Signature 1").locator("svg")
      const before = await drawing.boundingBox()
      await drag(page, page.locator("[data-resize]"), 30, 10)
      const after = await drawing.boundingBox()
      expect(after?.width).toBeCloseTo((before?.width ?? 0) + 30, 0)
      const ratioOf = (box: typeof before) => (box?.width ?? 0) / (box?.height ?? 1)
      expect(ratioOf(after)).toBeCloseTo(ratioOf(before), 1)
    })
  })

  context("when a person signs another PDF", () => {
    it("keeps the signature, but not where it was", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      await typeSignature(page)
      await expect(button(page, "Signature 1")).toBeVisible()
      await choose(page, await upload("Annex.PDF", await lease()))
      await expect(button(page, "Remove Annex.PDF")).toBeVisible()
      await expect(button(page, "Signature 1")).toHaveCount(0)
      await button(page, "Add signature").click()
      await expect(button(page, "Signature 1")).toBeVisible()
      await signed(page, "Annex-signed.pdf")
    })
  })

  context("when the handwriting lacks a letter", () => {
    it("says which, and suggests to draw", async ({ page, expectAccessible }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      await nameField(page).fill("山田")
      await expect(page.getByText("The handwriting doesn't have “山” and “田”.")).toBeVisible()
      await expect(button(page, "Use signature")).toBeDisabled()
      await expectAccessible()
    })
  })

  context("when the handwriting is still loading", () => {
    it("doesn't take the name until all of it is written", async ({ page, expectAccessible }) => {
      const held = Promise.withResolvers<void>()
      await page.route(/caveat-latin-ext\..*woff/, async (route) => {
        await held.promise
        await route.continue()
      })
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      const name = nameField(page)
      await name.fill("Jan Łęcki")
      await expect(page.getByText("Loading the handwriting…")).toBeVisible()
      await expect(button(page, "Use signature")).toBeDisabled()
      await expectAccessible()
      await name.press("Enter")
      await expect(page.getByRole("dialog", { name: "Your signature" })).toBeVisible()
      await expect(button(page, "Signature 1")).toHaveCount(0)

      held.resolve()
      await expect(button(page, "Use signature")).toBeEnabled()
      await expect(page.getByText("Loading the handwriting…")).toHaveCount(0)
      await name.press("Enter")
      // A path for each of the eight letters.
      await expect(button(page, "Signature 1").locator("path")).toHaveCount(8)
    })

    it("says so if it can't be loaded, and tries again with the next letter", async ({ page }) => {
      await page.route(/caveat-latin-ext\..*woff/, (route) => route.abort())
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      await nameField(page).fill("Jan")
      await expect(page.getByText("The handwriting couldn't be loaded.")).toBeVisible()
      await expect(button(page, "Use signature")).toBeDisabled()
      await page.unrouteAll()
      await nameField(page).fill("Jana")
      await expect(button(page, "Use signature")).toBeEnabled()
    })
  })

  context("when a person types their name", () => {
    for (const [language, name, lacks] of [
      ["English", "Ann Lee"],
      ["Polish", "Łucja Żak"],
      ["Ukrainian", "Їжак Ґалаґан"],
      ["Vietnamese", "Ơn Thế", "“Ơ” and “ế”"],
    ] as const) {
      it(`asks the server for the same, once, if it is ${language}`, async ({ page }) => {
        await choose(page, await upload("Lease.pdf", await lease()))
        await button(page, "Add signature").click()
        await expect(page.getByRole("dialog", { name: "Your signature" })).toBeVisible()
        await page.waitForLoadState("networkidle")
        const asked = requestsFrom(page)

        await nameField(page).pressSequentially(name, { delay: 30 })
        if (lacks) await expect(page.getByText(`doesn't have ${lacks}.`)).toBeVisible()
        else await expect(button(page, "Use signature")).toBeEnabled()
        await page.waitForLoadState("networkidle")
        const fonts = fontsIn(asked)
        expect(fonts).toEqual(handwriting)
        // The program that reads them, which is the same for everyone.
        expect(asked.length - fonts.length).toBeLessThanOrEqual(1)

        const before = asked.length
        await nameField(page).fill("Žofie Щука Ann")
        await expect(button(page, "Use signature")).toBeEnabled()
        await page.waitForLoadState("networkidle")
        expect(asked).toHaveLength(before)
      })
    }

    it("puts the outlines that they saw into the PDF", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await button(page, "Add signature").click()
      await nameField(page).fill("Ann Łęcka Їжак")
      await expect(button(page, "Use signature")).toBeEnabled()
      const pad = page.getByRole("img", { name: "Area to draw your signature in" })
      const seen = await pad
        .locator("path")
        .evaluateAll((paths) => paths.map((path) => path.getAttribute("d") ?? ""))
      expect(seen).toHaveLength(12)
      await button(page, "Use signature").click()
      const { doc } = await signed(page)
      expect(outlinesIn(doc)).toEqual(seen.map(pointsOf))
    })

    it("asks for none of it from those who draw", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      const asked = requestsFrom(page)
      await button(page, "Add signature").click()
      await drag(page, page.getByRole("img", { name: "Area to draw your signature in" }), 60, 20)
      await button(page, "Use signature").click()
      await signed(page)
      expect(asked.filter((path) => path.includes("caveat"))).toEqual([])
    })
  })

  context("when a person adds a date", () => {
    it("asks the server for the same as for a name", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease()))
      await expect(button(page, "Add date")).toBeEnabled()
      await page.waitForLoadState("networkidle")
      const asked = requestsFrom(page)
      await button(page, "Add date").click()
      await expect(button(page, "Date 1")).toBeVisible()
      expect(fontsIn(asked)).toEqual(handwriting)
    })
  })

  context("when a person turns to another page", () => {
    it("tells a screen reader which one", async ({ page }) => {
      await choose(page, await upload("Lease.pdf", await lease(3)))
      const announced = (text: string) => page.getByRole("status").filter({ hasText: text })
      await button(page, "Next page").click()
      await expect(announced("Page 2 of 3")).toBeAttached()
      await page.getByRole("textbox", { name: "Page" }).fill("3")
      await expect(announced("Page 3 of 3")).toBeAttached()
      await button(page, "Previous page").click()
      await expect(announced("Page 2 of 3")).toBeAttached()
    })
  })

  context("when another writer left a page's coordinates changed", () => {
    for (const name of ["stray-restore", "restore-in-comment"]) {
      it(`signs where the preview shows it (${name})`, async ({ page }, testInfo) => {
        it.skip(!usesPoppler, "Poppler isn't installed.")
        const file = await fixture(name)
        await choose(page, file)
        await button(page, "Add signature").click()
        await typeSignature(page)
        const expected = await shown(page)
        const { bytes } = await signed(page, `${name}-signed.pdf`)

        const before = await render(file.buffer, testInfo.outputPath("before"))
        const after = await render(bytes, testInfo.outputPath("after"))
        const found = boundsOf(inkIn(after))
        for (const side of ["left", "top", "right", "bottom"] as const) {
          expect(Math.abs(found[side] - expected[side]), side).toBeLessThan(3)
        }
        // The rest of the page looks as it did. The margin is for the ink's soft edges.
        const changed = Array.from({ length: before.width * before.height }, (_, at) => at).filter(
          (at) => {
            const [x, y] = [at % before.width, Math.floor(at / before.width)]
            const inside =
              x >= found.left - 2 &&
              x < found.right + 2 &&
              y >= found.top - 2 &&
              y < found.bottom + 2
            const pixel = (image: Render) => image.pixels.subarray(at * 3, at * 3 + 3)
            return !inside && !pixel(before).equals(pixel(after))
          },
        )
        expect(changed).toEqual([])
      })
    }
  })

  context("when something on the page lies on top of the signature", () => {
    it("says so before they download, until it is moved away", async ({
      page,
      expectAccessible,
    }, testInfo) => {
      const file = await fixture("text-box")
      await choose(page, file)
      await button(page, "Add signature").click()
      await typeSignature(page)
      const mark = button(page, "Signature 1")
      const notice = page.getByText("It can hide parts of Signature 1 in the signed PDF")
      // To the top of the page, and then down into the white box, 100 to 200 points from there.
      const press = (key: string, times: number): Promise<void> =>
        times === 0 ? Promise.resolve() : mark.press(key).then(() => press(key, times - 1))
      await press("Shift+ArrowUp", 40)
      await expect(notice).toHaveCount(0)
      await press("Shift+ArrowDown", 6)
      await expect(notice).toBeVisible()
      await expectAccessible()

      // What Poppler makes of it bears the notice out: none of the ink is left to see.
      const hidden = await signed(page, "text-box-signed.pdf")
      await expect(notice).toBeVisible()
      if (usesPoppler) {
        expect(inkIn(await render(hidden.bytes, testInfo.outputPath("under")))).toEqual([])
      }

      await press("Shift+ArrowDown", 10)
      await expect(notice).toHaveCount(0)
      const clear = await signed(page, "text-box-signed.pdf")
      if (usesPoppler) {
        expect(inkIn(await render(clear.bytes, testInfo.outputPath("clear")))).not.toEqual([])
      }
    })
  })

  context("when the PDF already has a digital signature", () => {
    it("warns that it won't be valid", async ({ page, expectAccessible }) => {
      const doc = await lease()
      const { context: objects } = doc
      const field = objects.register(
        objects.obj({
          FT: "Sig",
          T: PDFString.of("signature"),
          V: { Type: "Sig", Name: PDFString.of("Ann") },
        }),
      )
      doc.catalog.set(PDFName.of("AcroForm"), objects.obj({ Fields: [field], SigFlags: 3 }))
      await choose(page, await upload("Lease.pdf", doc))
      await expect(page.getByText("This PDF has a digital signature.")).toBeVisible()
      await expectAccessible()
    })
  })

  context("when the PDF unlocks features of Adobe Reader", () => {
    it("warns that they are likely to be switched off", async ({ page, expectAccessible }) => {
      await choose(page, await fixture("usage-rights"))
      await expect(page.getByText("This PDF unlocks extra features in Adobe Reader")).toBeVisible()
      await expectAccessible()
    })
  })

  context("when a file can't be used", () => {
    it("says why, and takes another one", async ({ page, expectAccessible }) => {
      const locked = await lease()
      await locked.encrypt({ userPassword: "secret", ownerPassword: "secret" })
      await choose(page, await upload("locked.pdf", locked))
      await expect(page.getByText("locked.pdf is protected with a password")).toBeVisible()
      await expectAccessible()
      const broken = { name: "broken.pdf", mimeType: "application/pdf" }
      await choose(page, { ...broken, buffer: Buffer.from("%PDF-1.7 cut") })
      await expect(page.getByText("broken.pdf is damaged")).toBeVisible()
      await choose(page, { ...broken, name: "fake.pdf", buffer: Buffer.from("not a PDF") })
      await expect(page.getByText("fake.pdf isn't a PDF")).toBeVisible()
      await choose(page, await upload("Lease.pdf", await lease()))
      await expect(page.getByText("fake.pdf isn't a PDF")).toHaveCount(0)
      await expect(button(page, "Add signature")).toBeEnabled()
    })
  })

  context("when readers open a file that can't be changed safely", () => {
    it("suggests to print it to a new one", async ({ page }) => {
      // One of its pages doesn't say that it is a page, so not every library counts it.
      await choose(page, await fixture("page-without-type"))
      await expect(
        page.getByText("page-without-type.pdf is damaged, or made in a way"),
      ).toBeVisible()
      await expect(page.getByText("print it to a new PDF first")).toBeVisible()
    })
  })

  context("when the file is gone by the time it is signed", () => {
    it("says that it failed, and keeps the signature", async ({ page }, testInfo) => {
      const path = testInfo.outputPath("Lease.pdf")
      await writeFile(path, (await upload("Lease.pdf", await lease())).buffer)
      await page.locator('input[type="file"]').setInputFiles(path)
      await button(page, "Add signature").click()
      await typeSignature(page)
      await rm(path)
      await button(page, "Sign PDF").click()
      await expect(page.getByText("The PDF couldn't be signed.")).toBeVisible()
      await expect(button(page, "Signature 1")).toBeVisible()
    })
  })

  it("sends nothing anywhere", async ({ page }) => {
    const sent: string[] = []
    const problems: string[] = []
    page.on("request", (request) => {
      if (request.method() !== "GET") sent.push(request.url())
    })
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text())
    })
    await choose(page, await upload("Lease.pdf", await lease()))
    await button(page, "Add signature").click()
    await typeSignature(page)
    await signed(page)
    expect(sent).toEqual([])
    expect(problems).toEqual([])
  })
})
