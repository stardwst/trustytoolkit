import { readFile } from "node:fs/promises"

import { PDFDocument } from "@cantoo/pdf-lib"
import type { Locator, Page } from "@playwright/test"

import { button } from "./images.ts"
import { context, describe, expect, it, onceInWebKit, openTool } from "./test.ts"

/** Each page has a width of its own: 201 for the first, 202 for the second, and so on. */
const report = async (count: number) => {
  const doc = await PDFDocument.create()
  for (let index = 1; index <= count; index += 1) {
    doc.addPage([200 + index, 280]).drawText(`${index}`, { x: 70, y: 100, size: 90 })
  }
  const buffer = Buffer.from(await doc.save())
  return { name: "report.pdf", mimeType: "application/pdf", buffer }
}

const add = async (page: Page, count: number) => {
  await page.locator('input[type="file"]').setInputFiles([await report(count)])
  await expect(page.getByRole("checkbox")).toHaveCount(count)
}

const tile = (page: Page, number: number): Locator =>
  page.getByRole("listitem").filter({ has: page.locator(`[data-page="${number}"]`) })

const box = (page: Page, number: number): Locator => page.locator(`[data-page="${number}"]`)

/** The pages as they are shown, each by its number in the original. */
const shown = (page: Page): Promise<number[]> =>
  page
    .locator("[data-page]")
    .evaluateAll((boxes) => boxes.map((one) => Number((one as HTMLElement).dataset.page)))

const expectOrder = (page: Page, order: number[]) => expect.poll(() => shown(page)).toEqual(order)

const downloaded = async (page: Page): Promise<number[]> => {
  await button(page, "Save PDF").click()
  const started = page.waitForEvent("download")
  await page.getByRole("link", { name: "Download" }).click()
  const file = await started
  expect(file.suggestedFilename()).toBe("report-reordered.pdf")
  const doc = await PDFDocument.load(await readFile(await file.path()))
  return doc.getPages().map((sheet) => sheet.getWidth() - 200)
}

/** Where to hold a tile, and where to drop another one so that it goes in front of it. */
const placeOf = async (page: Page, number: number) => {
  const area = await tile(page, number).boundingBox()
  if (area === null) throw new Error(`Page ${number} isn't shown.`)
  const middle = { x: area.x + area.width / 2, y: area.y + area.height / 2 }
  return { middle, front: { x: area.x + 8, y: middle.y } }
}

const grab = async (page: Page, number: number) => {
  await tile(page, number).scrollIntoViewIfNeeded()
  const { middle } = await placeOf(page, number)
  await page.mouse.move(middle.x, middle.y)
  await page.mouse.down()
}

const status = (page: Page, text: string) => page.getByRole("status").getByText(text)

describe("Reorder PDF Pages", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/reorder-pdf-pages")
  })

  context("when a page is dragged with a mouse", () => {
    it("goes where it is dropped, in the new PDF too", async ({ page, expectAccessible }) => {
      await add(page, 4)
      await expect(button(page, "Save PDF")).toBeDisabled()
      await expect(page.getByRole("listitem").locator("img")).toHaveCount(4)
      await grab(page, 3)
      const { front } = await placeOf(page, 1)
      await page.mouse.move(front.x, front.y, { steps: 5 })
      await page.mouse.up()
      await expectOrder(page, [3, 1, 2, 4])
      await expect(status(page, "Page 3 is now number 1 of 4.")).toBeAttached()
      // Letting go is no click.
      await expect(box(page, 3)).not.toBeChecked()
      await expect(
        page.getByRole("checkbox", { name: "Page 3, now number 1", exact: true }),
      ).toBeVisible()
      await expectAccessible()
      expect(await downloaded(page)).toEqual([3, 1, 2, 4])
      await expectAccessible()
    })

    it("goes back when Escape is pressed", async ({ page }) => {
      await add(page, 3)
      await grab(page, 3)
      const { front } = await placeOf(page, 1)
      await page.mouse.move(front.x, front.y, { steps: 5 })
      await page.keyboard.press("Escape")
      await page.mouse.up()
      await expect(box(page, 1)).not.toBeChecked()
      await expect(box(page, 3)).not.toBeChecked()
      await expectOrder(page, [1, 2, 3])
      // The next click is one again.
      await box(page, 2).click()
      await expect(box(page, 2)).toBeChecked()
    })

    it("scrolls when it is held near an edge", async ({ page }) => {
      await add(page, 24)
      const list = page.getByRole("list", { name: "Pages of the PDF" }).locator("..")
      await list.evaluate((node) => node.scrollIntoView({ block: "end" }))
      await grab(page, 1)
      const area = (await list.boundingBox())!
      await page.mouse.move(area.x + area.width - 40, area.y + area.height - 4, { steps: 5 })
      const isAtEnd = () =>
        list.evaluate(
          (node) =>
            node.scrollTop > 0 && node.scrollTop + node.clientHeight >= node.scrollHeight - 2,
        )
      await expect.poll(isAtEnd, { timeout: 15_000 }).toBe(true)
      await page.mouse.up()
      await expect.poll(async () => (await shown(page)).indexOf(1)).toBeGreaterThan(18)
    })
  })

  context("when the list doesn't fit on the screen", () => {
    it("scrolls to all of it from the window's edge", async ({ page }) => {
      await page.setViewportSize({ width: 500, height: 300 })
      await add(page, 24)
      await grab(page, 1)
      await page.mouse.move(100, 296, { steps: 5 })
      // The last page can be seen, and dropped behind.
      const isSeen = () =>
        tile(page, 24).evaluate((node) => {
          const { top, height } = node.getBoundingClientRect()
          return top + height / 2 < innerHeight
        })
      await expect.poll(isSeen, { timeout: 15_000 }).toBe(true)
      await page.mouse.up()
      await expect.poll(async () => (await shown(page)).indexOf(1)).toBeGreaterThan(15)
    })
  })

  context("when a page is let go outside of the list", () => {
    it("goes back, and the page says so", async ({ page }) => {
      await add(page, 3)
      await grab(page, 3)
      const { front } = await placeOf(page, 1)
      await page.mouse.move(front.x, front.y, { steps: 5 })
      const list = page.getByRole("list", { name: "Pages of the PDF" }).locator("..")
      const area = (await list.boundingBox())!
      await page.mouse.move(front.x, area.y - 20, { steps: 5 })
      await page.mouse.up()
      await expect(page.getByText("Nothing was moved, as you let go outside")).toBeVisible()
      await expectOrder(page, [1, 2, 3])
      await expect(button(page, "Undo")).toBeDisabled()
    })
  })

  context("when a page is dragged with a finger", () => {
    const touch = (page: Page, name: string, at: { x: number; y: number }, by: string) =>
      page.evaluate(
        ([type, { x, y }, on]) => {
          const target = on === "" ? window : document.querySelector(on)
          target?.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 7,
              pointerType: "touch",
              isPrimary: true,
              bubbles: true,
              clientX: x,
              clientY: y,
            }),
          )
        },
        [name, at, by] as const,
      )

    it("moves by its handle, and nowhere else", async ({ page }) => {
      await add(page, 3)
      await tile(page, 3).evaluate((node) => node.scrollIntoView({ block: "center" }))
      const from = (await placeOf(page, 3)).middle
      const { front } = await placeOf(page, 1)
      const drag = async (by: string) => {
        await touch(page, "pointerdown", from, by)
        await touch(page, "pointermove", front, "")
        await touch(page, "pointerup", front, "")
      }
      await drag('[data-page="3"]')
      await expectOrder(page, [1, 2, 3])
      await drag('li:has([data-page="3"]) [data-handle]')
      await expectOrder(page, [3, 1, 2])
    })
  })

  context("when only a keyboard is used", () => {
    it.skip(onceInWebKit, "Keys do the same on every screen.")

    it("moves pages, and keeps focus on the one that was moved", async ({ page }) => {
      await add(page, 5)
      await box(page, 1).focus()
      await page.keyboard.press("Shift+ArrowRight")
      await expectOrder(page, [2, 1, 3, 4, 5])
      await expect(box(page, 1)).toBeFocused()
      await page.keyboard.press("Shift+End")
      await expectOrder(page, [2, 3, 4, 5, 1])
      await expect(box(page, 1)).toBeFocused()
      await expect(status(page, "Page 1 is now number 5 of 5.")).toBeAttached()
      // Without Shift, only focus moves, in the order that the pages have now.
      await page.keyboard.press("ArrowLeft")
      await expect(box(page, 5)).toBeFocused()
      await page.keyboard.press("Space")
      await page.keyboard.press("ArrowLeft")
      await page.keyboard.press("Space")
      await page.keyboard.press("Shift+Home")
      await expectOrder(page, [4, 5, 2, 3, 1])
      await expect(box(page, 4)).toBeFocused()
      await expect(status(page, "2 pages are now numbers 1 to 2 of 5.")).toBeAttached()
    })
  })

  context("when several pages are moved with a key", () => {
    it.skip(onceInWebKit, "Keys do the same on every screen.")

    it("goes by the first of them, and says so when there is no room", async ({ page }) => {
      await add(page, 6)
      await page.getByRole("textbox", { name: "Pages to move" }).fill("2, 6")
      await box(page, 6).focus()
      await page.keyboard.press("Shift+ArrowRight")
      await expectOrder(page, [1, 3, 2, 6, 4, 5])
      await page.keyboard.press("Shift+ArrowLeft")
      await expectOrder(page, [1, 2, 6, 3, 4, 5])
      await page.keyboard.press("Shift+End")
      await expectOrder(page, [1, 3, 4, 5, 2, 6])
      await expect(box(page, 6)).toBeFocused()
      await expect(status(page, "2 pages are now numbers 5 to 6 of 6.")).toBeAttached()
      for (const key of ["End", "ArrowRight", "ArrowDown"]) {
        // oxlint-disable-next-line no-await-in-loop
        await page.keyboard.press("Shift+Home")
        // oxlint-disable-next-line no-await-in-loop
        await page.keyboard.press("Shift+End")
        // oxlint-disable-next-line no-await-in-loop
        await page.keyboard.press(`Shift+${key}`)
        // oxlint-disable-next-line no-await-in-loop
        await expect(status(page, "2 pages stay numbers 5 to 6 of 6.")).toBeAttached()
      }
      await expectOrder(page, [1, 3, 4, 5, 2, 6])
    })
  })

  context("when pages are moved with the buttons", () => {
    it("moves the chosen ones together, and can take every step back", async ({ page }) => {
      await add(page, 5)
      await expect(button(page, "Move earlier")).toBeDisabled()
      await page.getByRole("textbox", { name: "Pages to move" }).fill("2, 4-5")
      await button(page, "Move earlier").click()
      await expectOrder(page, [2, 4, 5, 1, 3])
      await button(page, "Move later").click()
      await expectOrder(page, [1, 2, 4, 5, 3])

      const place = page.getByRole("textbox", { name: "New place" })
      await place.fill("6")
      await button(page, "Move there").click()
      await expect(page.getByText("Write a number from 1 to 5.")).toBeVisible()
      await expectOrder(page, [1, 2, 4, 5, 3])
      await place.fill("3")
      await place.press("Enter")
      await expectOrder(page, [1, 3, 2, 4, 5])

      for (const order of [
        [1, 2, 4, 5, 3],
        [2, 4, 5, 1, 3],
        [1, 2, 3, 4, 5],
      ]) {
        // Each step starts where the last one ended.
        // oxlint-disable-next-line no-await-in-loop
        await button(page, "Undo").click()
        // oxlint-disable-next-line no-await-in-loop
        await expectOrder(page, order)
      }
      await expect(button(page, "Undo")).toBeDisabled()
      await expect(button(page, "Save PDF")).toBeDisabled()
    })

    it("chooses pages with Shift in the order that they have now", async ({ page }) => {
      await add(page, 5)
      await button(page, "Reverse order").click()
      await box(page, 5).click()
      await box(page, 3).click({ modifiers: ["Shift"] })
      await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3)
      await expect(box(page, 4)).toBeChecked()
    })
  })

  context("when the order is turned around", () => {
    it.skip(onceInWebKit, "The saved file doesn't depend on the screen.")

    it("saves the document back to front, and ends with the next move", async ({ page }) => {
      await add(page, 3)
      await button(page, "Reverse order").click()
      expect(await downloaded(page)).toEqual([3, 2, 1])
      await button(page, "Undo").click()
      await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
    })
  })

  context("when a PDF has only one page", () => {
    it.skip(onceInWebKit, "It says the same on every screen.")

    it("says that there is nothing to move", async ({ page }) => {
      await add(page, 1)
      await expect(page.getByText("so there is nothing to move.")).toBeVisible()
      await expect(button(page, "Reverse order")).toBeDisabled()
    })
  })
})
