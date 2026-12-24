import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"
import { secrets, tracesOf } from "./typing.ts"

const path = "/text-compare"

const area = (page: Page, which: "First" | "Second") =>
  page.getByRole("textbox", { name: `${which} text` })
const rows = (page: Page) => page.getByRole("table").getByRole("row")
const same = (page: Page) => page.getByText("The texts are the same.").first()
const option = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true })
const choose = async (page: Page, name: string) => {
  await page.getByText(name, { exact: true }).click()
  await expect(option(page, name)).toBeChecked()
}

const compare = async (page: Page, first: string, second: string) => {
  await area(page, "First").fill(first)
  await area(page, "Second").fill(second)
}

const file = (name: string, content: string | Buffer) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(content),
})

const upload = async (page: Page, first: string | Buffer, second: string | Buffer) => {
  await page.getByLabel("First file").setInputFiles(file("old.txt", first))
  await page.getByLabel("Second file").setInputFiles(file("new.txt", second))
}

const download = async (page: Page) => {
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Download diff").click(),
  ])
  return { name: saved.suggestedFilename(), content: await readFile(await saved.path(), "utf8") }
}

/** Firefox gives no text to a paste event that a script makes, so this one brings its own. */
const paste = (page: Page, which: "First" | "Second", text: string) =>
  area(page, which).evaluate((element, pasted) => {
    const event = new Event("paste", { bubbles: true, cancelable: true })
    element.dispatchEvent(Object.assign(event, { clipboardData: { getData: () => pasted } }))
  }, text)

const lines = (count: number, line: (index: number) => string) =>
  Array.from({ length: count }, (_, index) => `${line(index)}\n`).join("")

describe("Text Compare", () => {
  context("when a person pastes two texts", () => {
    it("shows what changed, and gives it as a diff", async ({ page, expectAccessible }) => {
      await openTool(page, path)
      await expectAccessible()
      await area(page, "First").fill("one\nport: 80\nleft\ntwo\n")
      await expect(page.getByText("Now add the second text.")).toBeVisible()
      await area(page, "Second").fill("one\nport: 8080\ntwo\nnew\n")
      await expect(page.getByText("Lines removed: 1").first()).toBeVisible()
      await expect(page.getByText("Changed: 1").first()).toBeVisible()
      await expect(page.locator("ins").first()).toHaveText("80")
      await expectAccessible()

      await page.getByText("In one column", { exact: true }).click()
      await expect(rows(page).filter({ hasText: "Removed, line 3:" })).toContainText("left")
      await expect(rows(page).filter({ hasText: "Added, line 4:" })).toContainText("new")
      await expectAccessible()
      await page.getByText("Side by side", { exact: true }).click()
      await expect(rows(page).filter({ hasText: "Before the change, line 2:" })).toContainText(
        "After the change, line 2:",
      )

      const { name, content } = await download(page)
      expect(name).toBe("changes.diff")
      expect(content).toContain(
        "@@ -1,4 +1,4 @@\n one\n-port: 80\n-left\n+port: 8080\n two\n+new\n",
      )
    })

    it("says so if they are the same", async ({ page }) => {
      await openTool(page, path)
      await compare(page, "a\nb", "a\nb")
      await expect(same(page)).toBeVisible()
      await expect(page.getByText("no trace of how its lines ended").first()).toBeVisible()
      await expect(button(page, "Download diff")).toBeDisabled()
    })
  })

  context("when two lines look the same", () => {
    it("names what differs", async ({ page, expectAccessible }) => {
      await openTool(page, path)
      await compare(page, "10 €\ncafé\npay", "10\u00A0€\ncafe\u0301\np\u0430y")
      const said = (text: string) => expect(rows(page).getByText(text)).toBeVisible()
      await said("space (U+0020) in the first text, no-break space (U+00A0) in the second.")
      await said("Latin e (U+0065) and combining acute accent (U+0301) in the second.")
      await said("Latin a (U+0061) in the first text, Cyrillic \u0430 (U+0430) in the second.")
      await expectAccessible()
    })
  })

  context("when two files differ only in how lines end", () => {
    it("says so, and lets people ignore it", async ({ page }) => {
      await openTool(page, path)
      await upload(page, "a\r\nb\r\n", "a\nb\n")
      await expect(page.getByText("The first text ends its lines with CRLF").first()).toBeVisible()
      await expect(page.getByText("Changed: 2").first()).toBeVisible()
      await choose(page, "White space at line ends")
      await expect(
        page.getByText("The texts are the same, apart from what you chose to ignore.").first(),
      ).toBeVisible()
      const { name, content } = await download(page)
      expect(name).toBe("old.diff")
      expect(content).toContain(
        "--- a/old.txt\n+++ b/old.txt\n@@ -1,2 +1,2 @@\n-a\r\n-b\r\n+a\n+b\n",
      )
    })
  })

  context("when a file can't be used", () => {
    it("says why, and gives the text back afterwards", async ({ page, expectAccessible }) => {
      await openTool(page, path)
      await area(page, "First").fill("typed")
      await upload(page, Buffer.from([0xe9, 0x21]), "a")
      await expect(page.getByText("old.txt isn't text in UTF-8 or UTF-16.")).toBeVisible()
      await expectAccessible()
      await button(page, "Remove old.txt").click()
      await expect(area(page, "First")).toHaveValue("typed")
    })
  })

  context("when texts are long", () => {
    const first = lines(20_000, (index) => `line ${index}`)
    const second = lines(20_000, (index) => (index % 3 === 0 ? `other ${index}` : `line ${index}`))

    it("draws what is in view, and saves all of it", async ({ page }) => {
      it.slow()
      await openTool(page, path)
      await upload(page, first, second)
      const patient = { timeout: 30_000 }
      await expect(rows(page).filter({ hasText: "other 0" }).first()).toBeVisible(patient)
      expect(await rows(page).count()).toBeLessThan(1500)
      await page.getByRole("region", { name: "Differences" }).evaluate((element) => {
        element.scrollTop = element.scrollHeight
      })
      await expect(rows(page).filter({ hasText: "other 19998" }).first()).toBeVisible(patient)
      expect(await rows(page).count()).toBeLessThan(1500)
      const { content } = await download(page)
      expect(content.match(/^\+other/gm)?.length).toBe(6667)
    })

    it("hides equal lines, and shows them when somebody wants to see them", async ({ page }) => {
      await openTool(page, path)
      await compare(
        page,
        lines(200, String),
        lines(200, (index) => (index === 0 ? "x" : `${index}`)),
      )
      await button(page, "Show equal lines (196)").click()
      await expect(rows(page).filter({ hasText: "Line 5:" }).first()).toBeFocused()
      await expect(rows(page).filter({ hasText: "Line 200:" }).first()).toBeAttached()
    })

    it("lists a long pasted text like a file", async ({ page }) => {
      await openTool(page, path)
      await area(page, "First").fill("start ")
      await paste(page, "First", lines(6000, String).replaceAll("\n", "\r\n"))
      await expect(page.getByText("Pasted text.txt")).toBeVisible()
      await area(page, "Second").fill("start 0")
      await expect(
        page.getByText("Lines removed: 5999").or(page.getByText("Lines removed: 5,999")).first(),
      ).toBeVisible()
      await button(page, "Remove Pasted text.txt").click()
      await expect(area(page, "First")).toHaveValue("start ")
    })
  })

  context("when a person drops files on the page", () => {
    it("takes two for both sides, and one for the side it is dropped on", async ({ page }) => {
      await openTool(page, path)
      const drop = (which: "First" | "Second", files: Record<string, string>) =>
        area(page, which).evaluate((element, contents) => {
          const dataTransfer = new DataTransfer()
          for (const [name, content] of Object.entries(contents)) {
            dataTransfer.items.add(new File([content], name))
          }
          const options = { dataTransfer, bubbles: true, cancelable: true }
          element.dispatchEvent(new DragEvent("drop", options))
        }, files)
      await area(page, "First").fill("typed")
      await drop("Second", { "two.txt": "typed" })
      await expect(same(page)).toBeVisible()
      await button(page, "Clear").click()
      await expect(area(page, "Second")).toBeVisible()
      await drop("Second", { "a.txt": "1", "b.txt": "2" })
      await expect(button(page, "Remove a.txt")).toBeVisible()
      await expect(button(page, "Remove b.txt")).toBeVisible()
    })
  })

  context("when the screen is small and the text is large", () => {
    it("fits, and shows a text from right to left in its own direction", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await openTool(page, path)
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%"
      })
      await compare(page, "שלום world 3\nabc", `שלום world 4\n${"abc".repeat(50)}`)
      const line = page.locator("td [dir=rtl]").first()
      await expect(line).toContainText("שלום world")
      const width = () => page.evaluate(() => document.documentElement.scrollWidth)
      expect(await width()).toBeLessThanOrEqual(320)
      await page.getByText("Side by side", { exact: true }).click()
      expect(await width()).toBeLessThanOrEqual(320)
    })
  })

  context("when a person goes to another page and back, or reloads", () => {
    it("has forgotten the texts and the result", async ({ page }) => {
      await openTool(page, path)
      const expectEmpty = async () => {
        await page.locator("astro-island:not([ssr])").first().waitFor({ state: "attached" })
        await expect(area(page, "First")).toHaveValue("")
        await expect(area(page, "Second")).toHaveValue("")
        await expect(page.getByRole("table")).toHaveCount(0)
        await expect(button(page, "Clear")).toBeDisabled()
      }
      await compare(page, "hunter1", "hunter2")
      await expect(page.getByRole("table")).toBeVisible()
      await page.goto("/licenses")
      await page.goBack()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Text Compare")
      await expectEmpty()
      await compare(page, "hunter1", "hunter2")
      await expect(page.getByRole("table")).toBeVisible()
      await choose(page, "Capital letters")
      await page.reload()
      await expectEmpty()
      // Firefox brings back what was chosen in a form, which must not differ from what the page does.
      await expect(option(page, "Capital letters")).not.toBeChecked()
    })
  })

  context("when the part that does the work didn't load", () => {
    it("keeps the texts, and works with the next try", async ({ page, expectAccessible }) => {
      await page.route(/\/worker-/, (route) => route.abort())
      await openTool(page, path)
      await compare(page, "a", "a")
      await expect(page.getByText("The tool couldn't do this.")).toBeVisible()
      await expectAccessible()
      await page.unroute(/\/worker-/)
      await button(page, "Try again").click()
      await expect(same(page)).toBeVisible()
    })
  })

  it("asks for the same whatever is typed, and keeps nothing", async ({ browser }) => {
    const all = await Promise.all(
      ["", ...secrets].map(async (text, index) => {
        const page = await browser.newPage()
        const traces = await tracesOf(page, path, async () => {
          if (index % 2 === 0) await compare(page, text, text && `${text}!`)
          else await upload(page, text, `${text}!`)
          if (text !== "") {
            await expect(page.getByRole("table")).toBeVisible()
            await download(page)
          }
        })
        await page.close()
        if (text !== "") expect(traces.sent + traces.kept).not.toContain(text)
        expect(traces.sent + traces.kept).not.toContain("old.txt")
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
