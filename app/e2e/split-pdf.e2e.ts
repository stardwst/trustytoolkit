import { readFile } from "node:fs/promises"

import { PDFDocument, PDFName } from "@cantoo/pdf-lib"
import type { Download, Page } from "@playwright/test"

import { fontsAskedFor, withCommonFonts } from "./fonts.ts"
import type { Upload } from "./images.ts"
import { takeAway } from "./pictures.ts"
import { context, describe, expect, it, openTool } from "./test.ts"

/** A PDF whose pages have widths of 101, 102 and so on, which tell them apart. */
const pdf = async (name: string, pages: number, password?: string) => {
  const doc = await PDFDocument.create()
  for (let index = 1; index <= pages; index += 1) {
    doc.addPage([100 + index, 200]).drawText(`Page ${index}`, { x: 10, y: 100, size: 20 })
  }
  if (password !== undefined) await doc.encrypt({ userPassword: password, ownerPassword: password })
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) }
}

/** A PDF that another program made. */
const fixture = async (name: string): Promise<Upload> => ({
  name: `${name}.pdf`,
  mimeType: "application/pdf",
  buffer: await readFile(new URL(`../../pdf/src/document/fixtures/${name}.pdf`, import.meta.url)),
})

const choose = (page: Page, file: Upload) =>
  page.locator('input[type="file"]').setInputFiles([file])

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })
const tile = (page: Page, number: number) =>
  page.getByRole("checkbox", { name: `Page ${number}`, exact: true })
const field = (page: Page) => page.getByRole("textbox", { name: "Pages" })

const download = async (page: Page): Promise<Download> => {
  const started = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  return started
}

const widths = async (file: Download): Promise<number[]> => {
  const doc = await PDFDocument.load(await readFile(await file.path()))
  return doc.getPages().map((sheet) => sheet.getWidth())
}

/** The names in a zip file, which it lists as they are. */
const namesIn = async (file: Download): Promise<string[]> => {
  const text = await readFile(await file.path(), "latin1")
  return [...new Set(text.match(/report-[\d-]+\.pdf/g))]
}

describe("Split PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/split-pdf")
  })

  context("when a PDF unlocks features in Adobe Reader", () => {
    it("says that the new files won't", async ({ page }) => {
      const doc = await PDFDocument.create()
      doc.addPage()
      doc.addPage()
      doc.catalog.set(PDFName.of("Perms"), doc.context.obj({ UR3: { Type: "Sig" } }))
      const buffer = Buffer.from(await doc.save())
      await choose(page, { name: "form.pdf", mimeType: "application/pdf", buffer })
      await expect(page.getByText("This PDF unlocks extra features in Adobe Reader")).toBeVisible()
    })
  })

  context("when a person takes pages out", () => {
    it("gives them one PDF with those pages", async ({ page, expectAccessible }) => {
      await choose(page, await pdf("report.pdf", 6))
      await expect(button(page, "Split PDF")).toBeDisabled()
      await expect(page.getByText("Choose at least one page.")).toBeVisible()
      await tile(page, 2).click()
      await tile(page, 5).click()
      await expect(field(page)).toHaveValue("2, 5")
      await expect(page.getByText("2 of 6 chosen")).toBeVisible()
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(6)
      await expectAccessible()

      await button(page, "Split PDF").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
      const file = await download(page)
      expect(file.suggestedFilename()).toBe("report-2_5.pdf")
      expect(await widths(file)).toEqual([102, 105])
    })

    it("sends nothing anywhere", async ({ page }) => {
      const sent: string[] = []
      page.on("request", (request) => {
        if (request.method() !== "GET") sent.push(request.url())
      })
      await choose(page, await pdf("report.pdf", 3))
      await field(page).fill("1")
      await button(page, "Split PDF").click()
      expect(await widths(await download(page))).toEqual([101])
      expect(sent).toEqual([])
    })
  })

  context("when a person types ranges", () => {
    it("gives them a PDF for each, in a zip file", async ({ page }) => {
      await choose(page, await pdf("report.pdf", 12))
      await field(page).fill("1-3, 4-6, 12")
      await expect(tile(page, 5)).toBeChecked()
      await expect(tile(page, 7)).not.toBeChecked()
      await page.getByText("A PDF per range").click()
      await expect(page.getByText("You will get 3 PDFs in a zip file.")).toBeVisible()
      await button(page, "Split PDF").click()
      const file = await download(page)
      expect(file.suggestedFilename()).toBe("report-split.zip")
      expect(await namesIn(file)).toEqual(["report-01-03.pdf", "report-04-06.pdf", "report-12.pdf"])
    })

    it("says what is wrong with them, and waits", async ({ page, expectAccessible }) => {
      await choose(page, await pdf("report.pdf", 3))
      await field(page).fill("2-9")
      await expect(page.getByText("This PDF has pages 1 to 3.")).toBeVisible()
      await expect(button(page, "Split PDF")).toBeDisabled()
      await expectAccessible()
      await field(page).fill("two")
      await expect(page.getByText("Write page numbers and ranges")).toBeVisible()
      await field(page).fill("2-")
      await expect(button(page, "Split PDF")).toBeEnabled()
    })
  })

  context("when every page should be a file", () => {
    it("needs no pages chosen", async ({ page }) => {
      await choose(page, await pdf("report.pdf", 3))
      await page.getByText("A PDF per page").click()
      await button(page, "Split PDF").click()
      await expect(page.getByText("Your 3 PDFs are ready, in one zip file.")).toBeVisible()
      expect(await namesIn(await download(page))).toEqual([
        "report-1.pdf",
        "report-2.pdf",
        "report-3.pdf",
      ])
    })
  })

  context("when a person uses the keyboard", () => {
    it("lets them move between pages and choose several at once", async ({ page }) => {
      await choose(page, await pdf("report.pdf", 9))
      await tile(page, 1).focus()
      await page.keyboard.press("ArrowRight")
      await expect(tile(page, 2)).toBeFocused()
      await page.keyboard.press("Space")
      await page.keyboard.press("End")
      await expect(tile(page, 9)).toBeFocused()
      await page.keyboard.press("ArrowLeft")
      await page.keyboard.press("Shift+Space")
      await expect(field(page)).toHaveValue("2-8")
      // The pages are one stop for the Tab key, however many there are.
      await page.keyboard.press("Tab")
      await expect(button(page, "Split PDF")).toBeFocused()
    })
  })

  context("when the browser hides what is on a canvas", () => {
    it("shows no previews, rather than noise, and still splits", async ({ page }) => {
      await page.addInitScript(() => {
        CanvasRenderingContext2D.prototype.getImageData = (x, y, width, height) =>
          new ImageData(width, height)
      })
      await openTool(page, "/split-pdf")
      await choose(page, await pdf("report.pdf", 3))
      await tile(page, 2).click()
      await button(page, "Split PDF").click()
      expect(await widths(await download(page))).toEqual([102])
      await expect(page.getByRole("checkbox")).toHaveCount(3)
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(0)
    })
  })

  context("when the browser has no canvas off the page", () => {
    it("still shows previews, as they don't need it", async ({ page }) => {
      await takeAway(page, "OffscreenCanvas")
      await openTool(page, "/split-pdf")
      await choose(page, await pdf("report.pdf", 3))
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(3)
    })
  })

  context("when a page uses the common fonts without bringing them along", () => {
    it("draws it with the site's own, and not with those of the device", async ({ page }) => {
      const fonts = fontsAskedFor(page)
      await choose(page, await withCommonFonts())
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(1)
      expect(fonts()).toEqual(["LiberationSans-Bold", "LiberationSans-Regular"])
    })
  })

  context("when a person clicks with Shift", () => {
    it("chooses all pages in between", async ({ page }) => {
      await choose(page, await pdf("report.pdf", 9))
      await tile(page, 3).click()
      await tile(page, 7).click({ modifiers: ["Shift"] })
      await expect(field(page)).toHaveValue("3-7")
    })
  })

  context("when something changes after a split", () => {
    it("takes the outdated result away", async ({ page }) => {
      await choose(page, await pdf("report.pdf", 3))
      await tile(page, 1).click()
      await button(page, "Split PDF").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()
      await tile(page, 2).click()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await button(page, "Split PDF").click()
      expect(await widths(await download(page))).toEqual([101, 102])
    })
  })

  context("when nothing tells what each page needs", () => {
    it("says that parts of other pages may be left", async ({ page, expectAccessible }) => {
      const warning = page.getByText("may still contain parts of the pages you left out")
      await choose(page, await fixture("libreoffice"))
      await tile(page, 1).click()
      await button(page, "Split PDF").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expect(warning).toHaveCount(0)

      await choose(page, await fixture("predictor-tiff"))
      await tile(page, 1).click()
      await button(page, "Split PDF").click()
      await expect(warning).toBeVisible()
      await expectAccessible()
      await tile(page, 2).click()
      await expect(warning).toHaveCount(0)
    })
  })

  context("when a file can't be used", () => {
    it("says why, and takes another", async ({ page, expectAccessible }) => {
      await choose(page, await pdf("locked.pdf", 2, "secret"))
      await expect(page.getByText("locked.pdf is protected with a password")).toBeVisible()
      await choose(page, {
        name: "fake.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("not a PDF"),
      })
      await expect(page.getByText("fake.pdf isn't a PDF")).toBeVisible()
      await expectAccessible()
      await choose(page, await pdf("report.pdf", 2))
      await expect(page.getByText("0 of 2 chosen")).toBeVisible()
      await expect(page.getByText("fake.pdf isn't a PDF")).toHaveCount(0)
    })
  })

  context("when there is only one page", () => {
    it("says that there is nothing to split", async ({ page }) => {
      await choose(page, await pdf("report.pdf", 1))
      await expect(page.getByText("so there is nothing to split")).toBeVisible()
      await expect(button(page, "Split PDF")).toBeDisabled()
    })
  })
})
