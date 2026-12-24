import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { context, describe, expect, it, openTool } from "./test.ts"
import { tracesOf } from "./typing.ts"

const password = (page: Page) => page.getByRole("group", { name: "Your password" }).locator("p")
const passphrase = (page: Page) => page.getByRole("group", { name: "Your passphrase" }).locator("p")
const box = (page: Page, name: string) => page.getByRole("checkbox", { name })

const choosePassphrase = async (page: Page) => {
  await page.getByText("Passphrase", { exact: true }).click()
  await expect(passphrase(page)).toHaveText(/^[a-z]+(-[a-z]+){5,}$/)
}

/** Stands in for the clipboard, which tests can't read in every browser. */
const watchClipboard = (page: Page, allowed: boolean) =>
  page.addInitScript((works) => {
    const copied: string[] = []
    Object.assign(globalThis, { copied })
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (!works) throw new Error("Not allowed.")
          copied.push(text)
        },
      },
    })
  }, allowed)

const copiedOn = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { copied: string[] }).copied)

describe("Password Generator", () => {
  it("has a strong password ready, and makes others", async ({ page, expectAccessible }) => {
    await openTool(page, "/password-generator")
    await expect(password(page)).toHaveText(/^\S{20}$/)
    await expect(page.getByText("Strong: 124 bits.")).toBeVisible()
    await expectAccessible()

    const first = await password(page).innerText()
    await button(page, "New password").click()
    await expect(password(page)).not.toHaveText(first)
    await expect(password(page)).toHaveText(/^\S{20}$/)
  })

  it("isn't in the page that the server sends", async ({ page, request }) => {
    const html = await (await request.get("/password-generator")).text()
    expect(html).toContain("Your password")
    await openTool(page, "/password-generator")
    const [shown] = /<p[^>]*translate="no"[^>]*>[^<]*<\/p>/.exec(html) ?? []
    expect(shown).toMatch(/><\/p>$/)
  })

  context("when a person changes the settings", () => {
    it("follows them", async ({ page }) => {
      await openTool(page, "/password-generator")
      await page.getByRole("textbox", { name: "Length" }).fill("64")
      await box(page, "Uppercase letters").uncheck({ force: true })
      await box(page, "Symbols").uncheck({ force: true })
      await box(page, "Leave out look-alikes").check({ force: true })
      await expect(password(page)).toHaveText(/^[a-km-z2-9]{64}$/)
      await expect(page.getByText("Very strong: 322 bits.")).toBeVisible()
    })
  })

  context("when no password is possible", () => {
    it("says why, and makes none", async ({ page, expectAccessible }) => {
      await openTool(page, "/password-generator")
      const length = page.getByRole("textbox", { name: "Length" })
      await length.fill("3")
      await expect(page.getByText("Type a whole number from 4 to 128.")).toBeVisible()
      await expect(password(page)).toHaveText("")
      await expect(button(page, "Copy")).toBeDisabled()
      await length.fill("8")
      await expect(password(page)).toHaveText(/^\S{8}$/)
      for (const name of ["Lowercase", "Uppercase", "Digits", "Symbols"])
        // oxlint-disable-next-line no-await-in-loop -- One click after the other, as a person does.
        await box(page, name).uncheck({ force: true })
      await expect(page.getByText("Choose at least one kind.")).toBeVisible()
      await expect(password(page)).toHaveText("")
      await expectAccessible()
    })
  })

  context("when a person wants a passphrase", () => {
    it("makes one from words", async ({ page, expectAccessible }) => {
      await openTool(page, "/password-generator")
      await choosePassphrase(page)
      await expect(page.getByText("Strong: 77 bits.")).toBeVisible()
      await expectAccessible()

      await page.getByRole("textbox", { name: "Words" }).fill("4")
      await page.getByRole("combobox", { name: "Between the words" }).click()
      await page.getByRole("option", { name: "Space" }).click()
      await box(page, "Start each word").check({ force: true })
      await box(page, "End one word").check({ force: true })
      await expect(passphrase(page)).toHaveText(/^([A-Z][a-z-]+\d? ){3}[A-Z][a-z-]+\d?$/)
      await expect(passphrase(page)).toHaveText(/\d/)
      await expect(page.getByText("Fair: 57 bits.")).toBeVisible()
    })
  })

  context("when the words don't load", () => {
    it("says so, and still makes passwords", async ({ page }) => {
      await page.route(/eff_large_wordlist/, (route) => route.abort())
      await openTool(page, "/password-generator")
      await expect(password(page)).toHaveText(/^\S{20}$/)
      await page.getByText("Passphrase", { exact: true }).click()
      await expect(page.getByText("The list of words didn't load.")).toBeVisible()
      await expect(button(page, "Copy")).toBeDisabled()
    })
  })

  context("when a person copies it", () => {
    it("puts it on the clipboard, and not before", async ({ page }) => {
      await watchClipboard(page, true)
      await openTool(page, "/password-generator")
      await button(page, "New password").click()
      await expect(password(page)).toHaveText(/^\S{20}$/)
      expect(await copiedOn(page)).toEqual([])
      const text = await password(page).innerText()
      await button(page, "Copy").click()
      await expect(page.getByText("Copied. It stays on the clipboard")).toBeVisible()
      expect(await copiedOn(page)).toEqual([text])
      await button(page, "New password").click()
      await expect(page.getByText("Copied.")).toHaveCount(0)
    })
  })

  context("when the browser doesn't allow copying", () => {
    it("selects it for the person", async ({ page }) => {
      await watchClipboard(page, false)
      await openTool(page, "/password-generator")
      await button(page, "Copy").click()
      await expect(page.getByText("The browser didn't allow copying.")).toBeVisible()
      const selected = await page.evaluate(() => getSelection()?.toString().trim())
      expect(selected).toBe(await password(page).innerText())
    })
  })

  context("when somebody comes back to the page", () => {
    it("has another password", async ({ page }) => {
      await openTool(page, "/password-generator")
      const first = await password(page).innerText()
      await page.evaluate(() =>
        dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
      )
      await expect(password(page)).not.toHaveText(first)
      await expect(password(page)).toHaveText(/^\S{20}$/)
    })
  })

  it("asks for the same whatever a person makes, and keeps nothing", async ({ browser }) => {
    const uses: ((page: Page) => Promise<void>)[] = [
      async () => {},
      choosePassphrase,
      async (page) => {
        await page.getByRole("textbox", { name: "Length" }).fill("9")
        await button(page, "New password").click()
        await box(page, "Digits").uncheck({ force: true })
        await button(page, "Copy").click()
      },
    ]
    const all = await Promise.all(
      uses.map(async (use) => {
        const page = await browser.newPage()
        await watchClipboard(page, true)
        const shown: string[] = []
        const traces = await tracesOf(page, "/password-generator", async () => {
          await use(page)
          shown.push(await password(page).or(passphrase(page)).innerText())
        })
        await page.close()
        const [secret = ""] = shown
        expect(secret.length).toBeGreaterThan(8)
        expect(traces.sent + traces.kept).not.toContain(secret)
        return traces
      }),
    )
    const [first] = all
    expect(first?.asked.filter((path) => path.includes("eff_large_wordlist"))).toHaveLength(1)
    for (const { asked, kept } of all) {
      expect(asked).toEqual(first?.asked)
      expect(kept).toBe(first?.kept)
    }
  })
})
