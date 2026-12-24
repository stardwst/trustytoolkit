import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"
import { paste, secrets, tracesOf } from "./typing.ts"

const area = (page: Page) => page.getByRole("textbox", { name: "Your text" })

/** The number under a label. */
const figure = (page: Page, label: string) =>
  page
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd")
    .first()

describe("Word Counter", () => {
  context("when a person types", () => {
    it("counts along", async ({ page, expectAccessible }) => {
      await openTool(page, "/word-counter")
      await expect(figure(page, "Words")).toHaveText("0")
      await expect(button(page, "Clear text")).toBeDisabled()

      await area(page).pressSequentially("It's well-known. Is it?")
      await expect(figure(page, "Words")).toHaveText("4")
      await expect(figure(page, "Characters")).toHaveText("23")
      await expect(page.getByText("20 without spaces")).toBeVisible()
      await expect(figure(page, "Sentences")).toHaveText("2")
      await expect(figure(page, "Paragraphs")).toHaveText("1")

      await area(page).press("Enter")
      await area(page).pressSequentially("Yes")
      await expect(figure(page, "Words")).toHaveText("5")
      await expect(figure(page, "Paragraphs")).toHaveText("2")
      await expectAccessible()
    })

    it("tells a screen reader once they pause", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      await area(page).pressSequentially("Hello there")
      await expect(page.getByText("Words: 2. Characters: 11.")).toBeAttached()
    })
  })

  context("when the text is in a script without spaces", anyScreen, () => {
    for (const [language, text, least, most, characters] of [
      ["Chinese", "我喜欢看书。今天天气很好。", 6, 8, "13"],
      ["Japanese", "私は学生です。東京に住んでいます。", 8, 12, "17"],
      ["Thai", "ฉันรักภาษาไทย", 3, 4, "11"],
    ] as const) {
      it(`finds the words in ${language}, and says that it is an estimate`, async ({ page }) => {
        await openTool(page, "/word-counter")
        await area(page).fill(text)
        await expect(figure(page, "Characters")).toHaveText(characters)
        const words = Number(await figure(page, "Words").textContent())
        expect(words).toBeGreaterThanOrEqual(least)
        expect(words).toBeLessThanOrEqual(most)
        await expect(page.getByText("so their number is an estimate")).toBeVisible()
      })
    }
  })

  context("when the text has emoji, accents and Hindi", () => {
    it("counts what people see as one character", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      await area(page).fill("👨‍👩‍👧‍👦🇵🇱e\u0301नमस्ते")
      await expect(figure(page, "Characters")).toHaveText("6")
    })
  })

  context("when the text is in Arabic", () => {
    it("runs from right to left, and back for English", async ({ page }) => {
      await openTool(page, "/word-counter")
      await area(page).fill("هل أنت بخير؟ نعم.")
      await expect(area(page)).toHaveCSS("direction", "rtl")
      await expect(figure(page, "Sentences")).toHaveText("2")
      await area(page).fill("Hello")
      await expect(area(page)).toHaveCSS("direction", "ltr")
    })
  })

  context("when a text has very many lines", () => {
    it("shows the beginning, and counts all", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      await paste(area(page), "one two\n".repeat(20_000))
      await expect(figure(page, "Words")).toHaveText("40,000")
      await expect(page.getByText("This text is too long to change here")).toBeVisible()
      expect((await area(page).inputValue()).split("\n")).toHaveLength(5000)
      await button(page, "Clear text").click()
      await area(page).fill("one")
      await expect(figure(page, "Words")).toHaveText("1")
    })
  })

  context("when a person pastes a book", () => {
    it("counts it and stays quick for the next letter", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      const line = "The quick brown fox jumps over the lazy dog. ".repeat(10).trim()
      await area(page).fill(Array.from({ length: 1500 }, () => line).join("\n"))
      await expect(figure(page, "Words")).toHaveText("135,000", { timeout: 15_000 })
      await expect(figure(page, "Paragraphs")).toHaveText("1,500")
      await expect(figure(page, "Reading time")).toHaveText("9 hr 27 min")
      await area(page).press("End")
      await area(page).pressSequentially(" end")
      await expect(figure(page, "Words")).toHaveText("135,001")
    })
  })

  context("when a person clears the text", () => {
    it("starts again, ready to type", async ({ page }) => {
      await openTool(page, "/word-counter")
      await area(page).fill("Some words")
      await button(page, "Clear text").click()
      await expect(area(page)).toHaveValue("")
      await expect(area(page)).toBeFocused()
      await expect(figure(page, "Words")).toHaveText("0")
    })
  })

  context("when lines end in the middle of sentences", () => {
    it("says what that does to the numbers", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      const line = "and so it went on for quite a while without an end"
      await area(page).fill([line, line, line, line].join("\n"))
      await expect(page.getByText("as in text copied from a PDF")).toBeVisible()
    })
  })

  context("when the part that counts didn't load", () => {
    it("keeps the text, and counts it with the next try", async ({ page, expectAccessible }) => {
      await page.route(/\/worker-/, (route) => route.abort())
      await openTool(page, "/word-counter")
      await area(page).fill("Some words")
      await expect(page.getByText("The tool couldn't be loaded.")).toBeVisible()
      await expectAccessible()

      await page.unroute(/\/worker-/)
      await button(page, "Try again").click()
      await expect(figure(page, "Words")).toHaveText("2")
      await expect(button(page, "Try again")).toHaveCount(0)
      await expect(area(page)).toHaveValue("Some words")
    })
  })

  context("when a person goes to another page and back", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      await area(page).fill("Hello")
      await expect(figure(page, "Words")).toHaveText("1")
      await page.goto("/licenses")
      await page.goBack()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Word Counter")
      await expect(area(page)).toHaveValue("")
      await expect(figure(page, "Words")).toHaveText("0")
    })
  })

  context("when the page is reloaded", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/word-counter")
      await area(page).fill("Some words")
      await page.reload()
      await expect(area(page)).toHaveValue("")
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", anyScreen, async ({ browser }) => {
    const all = await Promise.all(
      ["", ...secrets].map(async (text) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, "/word-counter", async () => {
          await area(page).fill(text)
          const seen = figure(page, "Characters")
          if (text === "") await expect(seen).toHaveText("0")
          else await expect(seen).not.toHaveText("0")
        })
        await page.close()
        if (text !== "") expect(traces.sent + traces.kept).not.toContain(text)
        return traces
      }),
    )
    const [first] = all
    expect(first?.asked.length).toBeGreaterThan(0)
    for (const { asked, kept } of all) {
      expect(asked).toEqual(first?.asked)
      expect(kept).toBe(first?.kept)
    }
  })
})
