import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"
import { secrets, tracesOf } from "./typing.ts"

const area = (page: Page) => page.getByRole("textbox", { name: "Your JSON" })
const result = (page: Page) => page.getByRole("textbox", { name: "Result" })
const valid = (page: Page) => page.locator("p", { hasText: "This is valid JSON." })

const choose = (page: Page, name: string, content: string | Buffer) =>
  page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(content),
  })

const download = async (page: Page) => {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Download").click(),
  ])
  return { name: file.suggestedFilename(), content: await readFile(await file.path(), "utf8") }
}

const rows = (count: number) =>
  JSON.stringify(Array.from({ length: count }, (_, id) => ({ id, name: `Person ${id}`, on: true })))

describe("JSON Formatter", () => {
  context("when a person pastes JSON", () => {
    const text = '{"b":12345678901234567890,"a":[1.0,{}],"1":"\\u00e9"}'
    const laidOut =
      '{\n  "b": 12345678901234567890,\n  "a": [\n    1.0,\n    {}\n  ],\n  "1": "\\u00e9"\n}'

    it("lays it out, and changes nothing else", async ({ page, expectAccessible }) => {
      await openTool(page, "/json-formatter")
      await expectAccessible()
      await area(page).fill(text)
      await expect(result(page)).toHaveValue(laidOut)
      await expect(valid(page)).toBeVisible()
      await expectAccessible()
      expect(await download(page)).toEqual({ name: "formatted.json", content: laidOut })

      await page.getByRole("combobox", { name: "Indent" }).click()
      await page.getByRole("option", { name: "Tab" }).click()
      await expect(result(page)).toHaveValue(laidOut.replaceAll("  ", "\t"))

      await area(page).fill(laidOut)
      await page.getByText("Minify", { exact: true }).click()
      await expect(result(page)).toHaveValue(text)
      expect(await download(page)).toEqual({ name: "minified.json", content: text })
    })
  })

  context("when it is broken", () => {
    it("says where and why, and takes people there", async ({ page, expectAccessible }) => {
      await openTool(page, "/json-formatter")
      await area(page).fill('{\n  "a": 1,\n  "b": None\n}')
      await expect(
        page.getByText("Line 3, column 8: JSON doesn't know this word.").first(),
      ).toBeVisible()
      await expect(page.locator("mark")).toHaveText("N")
      await expect(area(page)).toHaveAttribute("aria-invalid", "true")
      await expect(area(page)).toHaveAccessibleDescription(/^Line 3, column 8/)
      await expect(result(page)).toHaveValue("")
      await expect(button(page, "Copy")).toBeDisabled()
      await expectAccessible()

      await button(page, "Go to the error").click()
      await expect(area(page)).toBeFocused()
      await page.keyboard.type("null, 1")
      await expect(page.getByText("Line 3, column 14").first()).toBeVisible()
      await area(page).fill('{"b": null}')
      await expect(valid(page)).toBeVisible()
      await expect(button(page, "Go to the error")).toHaveCount(0)
    })
  })

  context("when a person chooses a file", () => {
    it("works on it, and gives the text back afterwards", async ({ page, expectAccessible }) => {
      await openTool(page, "/json-formatter")
      await choose(page, "people.json", `\uFEFF${rows(2)}`)
      const laidOut = JSON.stringify(JSON.parse(rows(2)), null, 2)
      await expect(result(page)).toHaveValue(laidOut)
      await expect(area(page)).toBeHidden()
      await expectAccessible()
      expect(await download(page)).toEqual({ name: "people-formatted.json", content: laidOut })

      await button(page, "Remove people.json").click()
      await expect(area(page)).toBeVisible()
      await expect(result(page)).toHaveValue("")
    })

    it("turns down one that isn't UTF-8", async ({ page }) => {
      await openTool(page, "/json-formatter")
      await choose(page, "old.json", Buffer.from([0x22, 0xe9, 0x22]))
      await expect(page.getByText("This file isn't text in UTF-8")).toBeVisible()
      await expect(button(page, "Copy")).toBeDisabled()
    })
  })

  context("when it is large", () => {
    it("shows the beginning, and saves all of it", async ({ page }) => {
      const text = rows(100_000)
      await openTool(page, "/json-formatter")
      await choose(page, "large.json", text)
      await expect(page.getByText("Only the beginning is shown here.")).toBeVisible({
        timeout: 20_000,
      })
      const { content } = await download(page)
      expect(content === JSON.stringify(JSON.parse(text), null, 2)).toBe(true)
    })

    it("lists a long pasted text like a file", async ({ page }) => {
      await openTool(page, "/json-formatter")
      await area(page).evaluate((element, text) => {
        // Firefox gives no text to an event that a script makes, so this one brings its own.
        const event = new Event("paste", { bubbles: true, cancelable: true })
        element.dispatchEvent(Object.assign(event, { clipboardData: { getData: () => text } }))
      }, rows(30_000))
      await expect(page.getByText("Pasted text.json")).toBeVisible()
      await expect(page.getByText("Only the beginning is shown here.")).toBeVisible({
        timeout: 20_000,
      })
      await expect(area(page)).toBeHidden()
    })
  })

  context("when the part that does the work didn't load", () => {
    it("keeps the text, and works with the next try", async ({ page, expectAccessible }) => {
      await page.route(/\/worker-/, (route) => route.abort())
      await openTool(page, "/json-formatter")
      await area(page).fill("[1]")
      await expect(page.getByText("The tool couldn't do this.")).toBeVisible()
      await expectAccessible()
      await page.unroute(/\/worker-/)
      await button(page, "Try again").click()
      await expect(result(page)).toHaveValue("[\n  1\n]")
    })
  })

  context("when the page is reloaded", () => {
    it("has forgotten the text", async ({ page }) => {
      await openTool(page, "/json-formatter")
      await area(page).fill("[1]")
      await expect(result(page)).not.toHaveValue("")
      await page.reload()
      await expect(area(page)).toHaveValue("")
      await expect(result(page)).toHaveValue("")
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", async ({ browser }) => {
    const texts = [...secrets.map((text) => JSON.stringify({ [text]: text })), "{broken", ""]
    const all = await Promise.all(
      texts.map(async (text, index) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, "/json-formatter", async () => {
          if (index % 2 === 0) await area(page).fill(text)
          else await choose(page, `${index}-secret.json`, text)
          if (text.endsWith("}")) await download(page)
        })
        await page.close()
        const secret = secrets[index] ?? "{broken"
        expect(traces.sent + traces.kept).not.toContain(secret)
        expect(traces.sent + traces.kept).not.toContain("-secret")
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
