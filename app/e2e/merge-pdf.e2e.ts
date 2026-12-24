import { readFile, rm, writeFile } from "node:fs/promises"

import { PDFBool, PDFDocument, PDFName } from "@cantoo/pdf-lib"
import type { Page } from "@playwright/test"

import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

type Upload = { name: string; mimeType: string; buffer: Buffer }

/** A PDF with one page, whose width tells it apart in the merged file. */
const pdf = async (name: string, width: number, password?: string): Promise<Upload> => {
  const doc = await PDFDocument.create()
  doc.addPage([width, 200])
  if (password !== undefined) await doc.encrypt({ userPassword: password, ownerPassword: password })
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) }
}

const add = (page: Page, ...files: Upload[]) =>
  page.locator('input[type="file"]').setInputFiles(files)

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

const downloaded = async (page: Page): Promise<PDFDocument> => {
  const download = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe("merged.pdf")
  return PDFDocument.load(await readFile(await file.path()))
}

const mergedWidths = async (page: Page): Promise<number[]> => {
  const doc = await downloaded(page)
  return doc.getPages().map((sheet) => sheet.getWidth())
}

describe("Merge PDF", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/merge-pdf")
  })

  context("when the system forces high contrast", () => {
    it("uses readable text in place of fixed-color lettering", async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" })
      const title = page.getByRole("heading", { name: "Merge PDF", level: 1 })
      await expect(title.getByText("Merge PDF", { exact: true })).toBeVisible()
      await expect(title.locator("img")).toBeHidden()
      const action = page.getByText("Choose PDF files", { exact: true })
      const colors = await action.evaluate((el) => {
        const { backgroundColor, color } = getComputedStyle(el)
        return { backgroundColor, color }
      })
      expect(colors.color).not.toBe(colors.backgroundColor)

      await add(page, await pdf("one.pdf", 101))
      const merge = button(page, "Merge PDFs")
      await expect(merge).toBeDisabled()
      await expect(merge).toHaveCSS("border-top-style", "dashed")
      await add(page, await pdf("two.pdf", 102))
      await expect(merge).toBeEnabled()
      await expect(merge).toHaveCSS("border-top-style", "solid")
    })
  })

  context("when someone checks how privacy works", () => {
    it("keeps their files and returns focus to the button", async ({ page, expectAccessible }) => {
      await add(page, await pdf("draft.pdf", 101))
      await expect(button(page, "Add another PDF")).toBeVisible()
      const privacy = button(page, "Your files stay on this device.")
      await privacy.click()
      await expect(page.getByRole("dialog", { name: "How privacy works" })).toBeVisible()
      await expectAccessible()
      await page.keyboard.press("Escape")
      await expect(privacy).toBeFocused()
      await expect(button(page, "Remove draft.pdf")).toBeVisible()
    })
  })

  context("when the last file is removed", () => {
    it("restores the introduction and picker", async ({ page }) => {
      await add(page, await pdf("draft.pdf", 101))
      const intro = page.getByText("Combine two or more PDFs into one file.")
      await expect(intro).toBeHidden()
      await button(page, "Remove draft.pdf").click()
      await expect(intro).toBeVisible()
      await expect(button(page, "Choose PDF files or drop PDFs here")).toBeFocused()
    })
  })

  context("when more files are picked before the page has listed the last ones", () => {
    it("takes them all", anyScreen, async ({ page }) => {
      const bytes = [...(await pdf("any.pdf", 101)).buffer]
      await page.locator('input[type="file"]').evaluate((element, content) => {
        const input = element as HTMLInputElement
        for (const name of ["a.pdf", "b.pdf", "c.pdf"]) {
          const picked = new DataTransfer()
          picked.items.add(new File([new Uint8Array(content)], name, { type: "application/pdf" }))
          input.files = picked.files
          input.dispatchEvent(new Event("input", { bubbles: true }))
        }
      }, bytes)
      await expect(button(page, "Merge PDFs")).toBeEnabled()
      await expect(page.getByRole("listitem")).toHaveText([/a\.pdf/, /b\.pdf/, /c\.pdf/])
    })
  })

  context("when a person merges files", () => {
    it("gives them one PDF in the order they chose", async ({ page, expectAccessible }) => {
      await expect(button(page, "Choose PDF files or drop PDFs here")).toBeVisible()
      await expect(button(page, "Merge PDFs")).toHaveCount(0)
      await add(page, await pdf("a.pdf", 101))
      await expect(button(page, "Merge PDFs")).toBeDisabled()
      await expect(page.getByText("Add at least two files")).toBeVisible()
      await add(page, await pdf("b.pdf", 102))
      await add(page, await pdf("c.pdf", 103))
      await button(page, "Move c.pdf up").click()
      await button(page, "Move c.pdf up").press("Enter")
      await button(page, "Remove b.pdf").click()
      await add(page, await pdf("d.pdf", 104))
      await expectAccessible()

      await button(page, "Merge PDFs").click()
      await expect(page.getByText("Your PDF is ready.")).toBeVisible()
      await expectAccessible()
      expect(await mergedWidths(page)).toEqual([103, 101, 104])
    })

    it("sends nothing anywhere", anyScreen, async ({ page }) => {
      const sent: string[] = []
      page.on("request", (request) => {
        if (request.method() !== "GET") sent.push(request.url())
      })
      await add(page, await pdf("a.pdf", 101), await pdf("b.pdf", 102))
      await button(page, "Merge PDFs").click()
      expect(await mergedWidths(page)).toEqual([101, 102])
      expect(sent).toEqual([])
    })
  })

  context("when a form was filled in in Polish", () => {
    it("keeps every letter", anyScreen, async ({ page }) => {
      const form = await PDFDocument.create()
      const field = form.getForm().createTextField("name")
      field.setText("Zażółć gęślą jaźń")
      field.addToPage(form.addPage([300, 200]), { x: 20, y: 50, width: 200, height: 20 })
      form.catalog.getOrCreateAcroForm().dict.set(PDFName.of("NeedAppearances"), PDFBool.True)
      const buffer = Buffer.from(await form.save({ updateFieldAppearances: false }))

      const file = { name: "umowa.pdf", mimeType: "application/pdf", buffer }
      await add(page, file, await pdf("b.pdf", 102))
      await button(page, "Merge PDFs").click()
      const [merged] = (await downloaded(page)).getForm().getFields()
      expect(merged?.acroField.dict.toString()).toContain(
        field.acroField.dict.get(PDFName.of("V"))?.toString(),
      )
    })
  })

  context("when the list changes after a merge", () => {
    it("takes the outdated result away", anyScreen, async ({ page }) => {
      await add(page, await pdf("a.pdf", 101), await pdf("b.pdf", 102))
      await button(page, "Merge PDFs").click()
      await expect(page.getByRole("link", { name: "Download" })).toBeVisible()
      await button(page, "Move b.pdf up").click()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
      await button(page, "Merge PDFs").click()
      expect(await mergedWidths(page)).toEqual([102, 101])
    })
  })

  context("when some files can't be used", () => {
    it("says why, and keeps the others", async ({ page, expectAccessible }) => {
      await add(
        page,
        await pdf("a.pdf", 101),
        await pdf("locked.pdf", 102, "secret"),
        { name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") },
        { name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 cut") },
        { name: "photo.png", mimeType: "image/png", buffer: Buffer.from("photo") },
        await pdf("b.pdf", 105),
      )
      await expect(page.getByText("locked.pdf is protected with a password")).toBeVisible()
      await expect(page.getByText("fake.pdf isn't a PDF")).toBeVisible()
      await expect(page.getByText("broken.pdf is damaged")).toBeVisible()
      await expect(page.getByText("photo.png isn't a PDF")).toBeVisible()
      await expectAccessible()
      await button(page, "Merge PDFs").click()
      expect(await mergedWidths(page)).toEqual([101, 105])
    })
  })

  context("when a file is gone by the time of the merge", () => {
    it("says that it failed, and keeps the list", anyScreen, async ({ page }, testInfo) => {
      const files = await Promise.all(
        [await pdf("a.pdf", 101), await pdf("b.pdf", 102)].map(async ({ name, buffer }) => {
          const path = testInfo.outputPath(name)
          await writeFile(path, buffer)
          return path
        }),
      )
      await page.locator('input[type="file"]').setInputFiles(files)
      await expect(button(page, "Merge PDFs")).toBeEnabled()
      await rm(files[1] ?? "")
      await button(page, "Merge PDFs").click()
      await expect(page.getByText("The files couldn't be merged.")).toBeVisible()
      await expect(button(page, "Remove a.pdf")).toBeVisible()
      await expect(button(page, "Remove b.pdf")).toBeVisible()
    })
  })
})
