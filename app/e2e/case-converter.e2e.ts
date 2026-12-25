import type { Page } from "@playwright/test"

import { holdAnswers } from "./answers.ts"
import { button } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"
import { paste, secrets, tracesOf } from "./typing.ts"

const area = (page: Page) => page.getByRole("textbox", { name: "Your text" })
const result = (page: Page) => page.getByRole("textbox", { name: "Result" })

const pick = async (page: Page, list: string, option: string) => {
  await page.getByRole("combobox", { name: list }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

describe("Case Converter", () => {
  context("when a text is cleared while the next one takes long", () => {
    it("doesn't go on showing a result", anyScreen, async ({ page }) => {
      const answers = await holdAnswers(page, false)
      await openTool(page, "/case-converter")
      await area(page).fill("first")
      await expect(result(page)).toHaveValue("FIRST")
      await answers.hold()
      await area(page).fill("second")
      await expect(page.getByText("Working on it…")).toBeVisible()
      await button(page, "Clear text").click()
      await expect(result(page)).toHaveValue("")
      await answers.release()
      await expect(result(page)).toHaveValue("")
    })
  })

  context("when a person types a text", () => {
    it("changes it to every case", async ({ page, expectAccessible }) => {
      await openTool(page, "/case-converter")
      await expectAccessible()
      await area(page).fill("the end of NASA. see https://example.com/A")
      await expect(result(page)).toHaveValue("THE END OF NASA. SEE HTTPS://EXAMPLE.COM/A")
      await pick(page, "Change to", "Title Case")
      await expect(result(page)).toHaveValue("The End of NASA. See https://example.com/A")
      await pick(page, "Change to", "Sentence case")
      await expect(result(page)).toHaveValue("The end of NASA. See https://example.com/A")
      await expect(page.getByText("Ordinary lines: 1.")).toBeVisible()
      await expect(page.getByText("An ordinary line keeps the capitals")).toBeVisible()
      await expectAccessible()
      await area(page).fill("parse HTML text")
      await pick(page, "Change to", "snake_case")
      await expect(result(page)).toHaveValue("parse_html_text")
      await expectAccessible()
    })

    it("says how it took the lines of a text, and what that means", anyScreen, async ({ page }) => {
      await openTool(page, "/case-converter")
      await pick(page, "Change to", "Sentence case")
      await area(page).fill(
        "USA AND EU\nThe Lord of the Rings\nAnna likes vitamin C\nMam psa i kota",
      )
      await expect(result(page)).toHaveValue(
        "Usa and eu\nThe lord of the rings\nAnna likes vitamin C\nMam psa I kota",
      )
      const counts = "with Caps Lock: 1. Lines typed as a headline: 1. Ordinary lines: 2."
      await expect(page.getByText(counts)).toBeVisible()
      await expect(page.getByText("USA becomes Usa")).toBeVisible()
      await expect(page.getByText("The word i becomes I")).toBeVisible()
      await pick(page, "Language of the text", "Any other language")
      await expect(result(page)).toHaveValue(/Mam psa i kota$/)
      await expect(page.getByText("The word i becomes I")).toHaveCount(0)
    })

    it(
      "leaves a line small that goes on from the one before, and says so",
      anyScreen,
      async ({ page }) => {
        await openTool(page, "/case-converter")
        await pick(page, "Change to", "Sentence case")
        await area(page).fill("The rain falls\non the roof.\nit stopped.")
        await expect(result(page)).toHaveValue("The rain falls\non the roof.\nIt stopped.")
        await expect(page.getByText("may go on from the line before")).toBeVisible()
      },
    )

    it("names what it left alone, and the short words of titles", anyScreen, async ({ page }) => {
      await openTool(page, "/case-converter")
      await area(page).fill("the 1990s of node.js in the U.S.")
      await expect(result(page)).toHaveValue("THE 1990S OF NODE.JS IN THE U.S.")
      await expect(page.getByText("the name of a file")).toHaveCount(0)
      await pick(page, "Change to", "Title Case")
      await expect(page.getByText("the name of a file: node.js.")).toBeVisible()
      await expect(result(page)).toHaveValue("The 1990s of node.js in the U.S.")
      await expect(page.getByText("The list is for English.")).toContainText("via, vs., yet, 'n'")
      await pick(page, "Language of the text", "Dutch")
      await expect(page.getByText("Every word gets a capital")).toBeVisible()
    })

    it("follows the rules of the language", anyScreen, async ({ page }) => {
      await openTool(page, "/case-converter")
      await area(page).fill("ılık istanbul")
      await expect(result(page)).toHaveValue("ILIK ISTANBUL")
      await expect(page.getByText("This text has letters of Turkish")).toBeVisible()
      await pick(page, "Language of the text", "Turkish")
      await expect(result(page)).toHaveValue("ILIK İSTANBUL")
      await expect(page.getByText("This text has letters of Turkish")).toHaveCount(0)
      await pick(page, "Language of the text", "Dutch")
      await pick(page, "Change to", "Capitalize Each Word")
      await area(page).fill("ijsberg")
      await expect(result(page)).toHaveValue("IJsberg")
      await pick(page, "Language of the text", "Any other language")
      await pick(page, "Change to", "UPPERCASE")
      await area(page).fill("Οδυσσέας Straße")
      await expect(result(page)).toHaveValue("ΟΔΥΣΣΕΑΣ STRASSE")
      await expect(page.getByText("German also allows")).toBeVisible()
    })

    it("clears it", async ({ page }) => {
      await openTool(page, "/case-converter")
      await expect(button(page, "Copy")).toBeDisabled()
      await area(page).fill("a")
      await expect(button(page, "Copy")).toBeEnabled()
      await button(page, "Clear text").click()
      await expect(area(page)).toBeFocused()
      await expect(area(page)).toHaveValue("")
      await expect(result(page)).toHaveValue("")
    })
  })

  context("when a person copies the result", () => {
    it("says so until it changes", anyScreen, async ({ page, browserName }) => {
      // The other browsers don't let a test read what was copied.
      it.skip(browserName !== "chromium")
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
      await openTool(page, "/case-converter")
      await area(page).fill("one\ntwo")
      await expect(result(page)).toHaveValue("ONE\nTWO")
      await button(page, "Copy").click()
      await expect(page.getByText("Copied.")).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("ONE\nTWO")
      await area(page).fill("three")
      await expect(page.getByText("Copied.")).toHaveCount(0)
    })
  })

  context("when a text has very many lines", () => {
    it("shows the beginning of both, and copies all", anyScreen, async ({ page, browserName }) => {
      await openTool(page, "/case-converter")
      const lines = 20_000
      await paste(area(page), "abc\n".repeat(lines))
      await expect(page.getByText("This text is too long to change here")).toBeVisible()
      await expect(page.getByText("Copy gives all of it.")).toBeVisible()
      await expect(area(page)).toHaveJSProperty("readOnly", true)
      expect((await result(page).inputValue()).split("\n")).toHaveLength(5000)
      if (browserName === "chromium") {
        await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
        await button(page, "Copy").click()
        await expect(page.getByText("Copied.")).toBeVisible()
        const copied = await page.evaluate(() => navigator.clipboard.readText())
        expect(copied.length).toBe(4 * lines)
      }
      await button(page, "Clear text").click()
      await area(page).fill("a")
      await expect(result(page)).toHaveValue("A")
    })
  })

  context("when the part that does the work didn't load", () => {
    it("keeps the text, and works with the next try", async ({ page, expectAccessible }) => {
      await page.route(/\/worker-/, (route) => route.abort())
      await openTool(page, "/case-converter")
      await area(page).fill("a")
      await expect(page.getByText("The tool couldn't do this.")).toBeVisible()
      await expectAccessible()
      await page.unroute(/\/worker-/)
      await button(page, "Try again").click()
      await expect(result(page)).toHaveValue("A")
    })
  })

  context("when a person goes to another page and back", () => {
    it("has forgotten the text", anyScreen, async ({ page }) => {
      await openTool(page, "/case-converter")
      await area(page).fill("a")
      await expect(result(page)).toHaveValue("A")
      await page.goto("/licenses")
      await page.goBack()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Case Converter")
      await expect(area(page)).toHaveValue("")
      await expect(result(page)).toHaveValue("")
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", anyScreen, async ({ browser }) => {
    const all = await Promise.all(
      [...secrets, "ağır ß", ""].map(async (text, index) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, "/case-converter", async () => {
          await area(page).fill(text)
          if (index % 2 === 0) await pick(page, "Change to", "Sentence case")
          if (index % 3 === 0) await pick(page, "Language of the text", "Turkish")
          if (text !== "") await expect(result(page)).not.toHaveValue("")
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
