import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"
import { tracesOf } from "./typing.ts"

const count = (page: Page) => page.getByRole("textbox", { name: "How much" })
const result = (page: Page) => page.getByRole("textbox", { name: "Placeholder text" })

const pick = async (page: Page, option: string) => {
  await page.getByRole("combobox", { name: "Of what" }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

describe("Lorem Ipsum Generator", () => {
  it("has three paragraphs ready, also without scripts", anyScreen, async ({ browser, page }) => {
    await openTool(page, "/lorem-ipsum-generator")
    const text = await result(page).inputValue()
    expect(text).toMatch(/^Lorem ipsum dolor sit amet, /)
    expect(text.split("\n\n")).toHaveLength(3)

    const plain = await browser.newContext({ javaScriptEnabled: false })
    const other = await plain.newPage()
    await other.goto("/lorem-ipsum-generator")
    await expect(result(other)).toHaveValue(text)
    await plain.close()
  })

  context("when a person chooses how much", () => {
    it("makes exactly that", async ({ page, expectAccessible }) => {
      await openTool(page, "/lorem-ipsum-generator")
      await expectAccessible()
      await pick(page, "Words")
      await count(page).fill("7")
      await expect(result(page)).toHaveValue("Lorem ipsum dolor sit amet, consectetur adipiscing.")
      await expect(page.locator("p", { hasText: "Words: 7. Characters: 51." })).toBeVisible()
      await count(page).fill("٧")
      await expect(page.locator("p", { hasText: "Words: 7. Characters: 51." })).toBeVisible()
      await page.getByText("Wrap paragraphs in <p>").click()
      await expect(result(page)).toHaveValue(
        "<p>Lorem ipsum dolor sit amet, consectetur adipiscing.</p>",
      )
      await expect(page.getByText("Characters: 51. The tags come on top.")).toBeVisible()
      await page.getByText("Start with").click()
      await expect(result(page)).not.toHaveValue(/Lorem ipsum dolor/)
      await expect(result(page)).toHaveValue(/^<p>[A-Z]/)
      await expectAccessible()
    })

    it("says which numbers it takes", async ({ page, expectAccessible }) => {
      await openTool(page, "/lorem-ipsum-generator")
      await count(page).fill("101")
      await expect(page.getByText("Enter a whole number from 1 to 100.")).toBeVisible()
      await expect(count(page)).toHaveAttribute("aria-invalid", "true")
      await expect(button(page, "Copy")).toBeDisabled()
      await expectAccessible()
      await pick(page, "Bytes")
      await expect(count(page)).not.toHaveAttribute("aria-invalid", "true")
      expect((await result(page).inputValue()).length).toBe(101)
      await count(page).fill("1,000")
      await expect(page.locator("p", { hasText: "Characters: 1,000." })).toBeVisible()
      await count(page).fill("1,00")
      await expect(count(page)).toHaveAttribute("aria-invalid", "true")
    })
  })

  context("when a person copies the text", () => {
    it("says so", anyScreen, async ({ page, browserName }) => {
      // The other browsers don't let a test read what was copied.
      it.skip(browserName !== "chromium")
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
      await openTool(page, "/lorem-ipsum-generator")
      await button(page, "Copy").click()
      await expect(page.getByText("Copied.")).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        await result(page).inputValue(),
      )
    })
  })

  it("asks for the same whatever is chosen, and keeps nothing", anyScreen, async ({ browser }) => {
    const all = await Promise.all(
      ["3", "77", "hunter2"].map(async (typed) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, "/lorem-ipsum-generator", async () => {
          await count(page).fill(typed)
          if (typed === "77") await pick(page, "Bytes")
        })
        await page.close()
        expect(traces.sent + traces.kept).not.toContain("hunter2")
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
