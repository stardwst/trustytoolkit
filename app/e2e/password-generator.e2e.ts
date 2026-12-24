import type { Page } from "@playwright/test"

import { button } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"
import { tracesOf } from "./typing.ts"

const password = (page: Page) => page.getByRole("group", { name: "Your password" }).locator("p")
const passphrase = (page: Page) => page.getByRole("group", { name: "Your passphrase" }).locator("p")

/** React makes the first password, so it is ready for people when there is one. */
const waitForPassword = (page: Page) => expect(password(page)).toHaveText(/^\S{20}$/)

const open = async (page: Page) => {
  await openTool(page, "/password-generator")
  await waitForPassword(page)
}

/** Switches a checkbox where people click, as its own input is hidden. */
const toggle = (page: Page, label: string) => page.getByText(label).click()

const choosePassphrase = async (page: Page) => {
  await page.getByText("Passphrase", { exact: true }).click()
  await expect(passphrase(page)).toHaveText(/^[a-z]+(-[a-z]+){5,}$/)
}

/** Stands in for the clipboard, which tests can't read in every browser. It can take a moment. */
const watchClipboard = (page: Page, allowed: boolean, delay = 0) =>
  page.addInitScript(
    ([works, wait]) => {
      const copied: string[] = []
      Object.assign(globalThis, { copied })
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            await new Promise((resolve) => setTimeout(resolve, wait))
            if (!works) throw new Error("Not allowed.")
            copied.push(text)
          },
        },
      })
    },
    [allowed, delay] as const,
  )

const copiedOn = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { copied: string[] }).copied)

/** Notes every password that the page shows, also those that a person replaces. */
const watchSecrets = (page: Page) =>
  page.addInitScript(() => {
    const secrets = new Set<string>()
    Object.assign(globalThis, { secrets })
    new MutationObserver(() => {
      const text = document.querySelector('fieldset > p[translate="no"]')?.textContent ?? ""
      if (text !== "") secrets.add(text)
    }).observe(document, { subtree: true, childList: true, characterData: true })
  })

const secretsOn = (page: Page) =>
  page.evaluate(() => [...(globalThis as unknown as { secrets: Set<string> }).secrets])

describe("Password Generator", () => {
  it("has a strong password ready, and makes others", async ({ page, expectAccessible }) => {
    await open(page)
    await expect(password(page)).toHaveText(/^\S{20}$/)
    await expect(page.getByText("Strong: 124 bits.")).toBeVisible()
    await expectAccessible()

    const first = await password(page).innerText()
    await button(page, "New password").click()
    await expect(password(page)).not.toHaveText(first)
    await expect(password(page)).toHaveText(/^\S{20}$/)
  })

  it("isn't in the page that the server sends", anyScreen, async ({ page, request }) => {
    const html = await (await request.get("/password-generator")).text()
    expect(html).toContain("Your password")
    await open(page)
    const [shown] = /<p[^>]*translate="no"[^>]*>[^<]*<\/p>/.exec(html) ?? []
    expect(shown).toMatch(/><\/p>$/)
  })

  context("when a person changes the settings", () => {
    it("follows them", anyScreen, async ({ page }) => {
      await open(page)
      await page.getByRole("textbox", { name: "Length" }).fill("64")
      await toggle(page, "Uppercase letters")
      await toggle(page, "Symbols, such as")
      await toggle(page, "Leave out look-alikes")
      await expect(password(page)).toHaveText(/^[a-km-z2-9]{64}$/)
      await expect(page.getByText("Very strong: 322 bits.")).toBeVisible()
    })
  })

  context("when no password is possible", () => {
    it("says why, and makes none", async ({ page, expectAccessible }) => {
      await open(page)
      const length = page.getByRole("textbox", { name: "Length" })
      await length.fill("3")
      await expect(page.getByText("Type a whole number from 4 to 128.")).toBeVisible()
      await expect(password(page)).toHaveText("")
      await expect(button(page, "Copy")).toBeDisabled()
      await length.fill("8")
      await expect(password(page)).toHaveText(/^\S{8}$/)
      for (const name of ["Lowercase letters", "Uppercase letters", "Digits", "Symbols, such as"])
        // oxlint-disable-next-line no-await-in-loop -- One click after the other, as a person does.
        await toggle(page, name)
      await expect(page.getByText("Choose at least one kind.")).toBeVisible()
      await expect(password(page)).toHaveText("")
      await expectAccessible()
    })
  })

  context("when a person wants a passphrase", () => {
    it("makes one from words", async ({ page, expectAccessible }) => {
      await open(page)
      await choosePassphrase(page)
      await expect(page.getByText("Strong: 77 bits.")).toBeVisible()
      await expectAccessible()

      await page.getByRole("textbox", { name: "Words" }).fill("4")
      await page.getByRole("combobox", { name: "Between the words" }).click()
      await page.getByRole("option", { name: "Space" }).click()
      await toggle(page, "Start each word")
      await toggle(page, "End one word")
      await expect(passphrase(page)).toHaveText(/^([A-Z][a-z-]+\d? ){3}[A-Z][a-z-]+\d?$/)
      await expect(passphrase(page)).toHaveText(/\d/)
      await expect(page.getByText("Fair: 57 bits.")).toBeVisible()
    })
  })

  context("when the words take long", () => {
    it("says that they are loading", anyScreen, async ({ page }) => {
      const { promise: waited, resolve: goOn } = Promise.withResolvers<void>()
      await page.route(/eff_large_wordlist/, async (route) => {
        await waited
        await route.continue()
      })
      await open(page)
      await page.getByText("Passphrase", { exact: true }).click()
      await expect(page.getByText("The list of words is still loading.")).toBeVisible()
      goOn()
      await expect(passphrase(page)).toHaveText(/^[a-z]+(-[a-z]+){5,}$/)
      await expect(page.getByText("The list of words is still loading.")).toHaveCount(0)
    })
  })

  context("when the words don't load", () => {
    it("says so, and still makes passwords", anyScreen, async ({ page }) => {
      await page.route(/eff_large_wordlist/, (route) => route.abort())
      await open(page)
      await expect(password(page)).toHaveText(/^\S{20}$/)
      await page.getByText("Passphrase", { exact: true }).click()
      await expect(page.getByText("The list of words didn't load.")).toBeVisible()
      await expect(button(page, "Copy")).toBeDisabled()
    })
  })

  context("when a person copies it", () => {
    it("puts it on the clipboard, and not before", anyScreen, async ({ page }) => {
      await watchClipboard(page, true)
      await open(page)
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

  context("when a person asks for another one before it is copied", () => {
    it("doesn't say that the new one is copied", anyScreen, async ({ page }) => {
      await watchClipboard(page, true, 500)
      await open(page)
      const old = await password(page).innerText()
      await button(page, "Copy").click()
      await button(page, "New password").click()
      await expect.poll(() => copiedOn(page)).toEqual([old])
      await expect(password(page)).not.toHaveText(old)
      await expect(page.getByText("Copied.")).toHaveCount(0)
    })
  })

  context("when the browser doesn't allow copying", () => {
    it("selects it for the person", anyScreen, async ({ page }) => {
      await watchClipboard(page, false)
      await open(page)
      await button(page, "Copy").click()
      await expect(page.getByText("The browser didn't allow copying.")).toBeVisible()
      const selected = await page.evaluate(() => getSelection()?.toString().trim())
      expect(selected).toBe(await password(page).innerText())
    })
  })

  context("when a person leaves the page", () => {
    it("forgets the password at once, and the settings", anyScreen, async ({ page }) => {
      await open(page)
      await choosePassphrase(page)
      const text = await page.evaluate(() => {
        dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }))
        return document.querySelector("fieldset")?.innerText
      })
      expect(text).toMatch(/^Your password\s+\S{20}\s*$/)
    })

    it("has another one when they come back", anyScreen, async ({ page }) => {
      await open(page)
      const first = await password(page).innerText()
      await choosePassphrase(page)
      await page.goto("/licenses")
      await page.goBack()
      await expect(password(page)).toHaveText(/^\S{20}$/)
      await expect(password(page)).not.toHaveText(first)
      await expect(page.getByRole("radio", { name: "Password" })).toBeChecked()
    })
  })

  context("when the page is reloaded", () => {
    it("shows what the browser has chosen", anyScreen, async ({ page }) => {
      await open(page)
      await choosePassphrase(page)
      await page.reload()
      await expect(password(page).or(passphrase(page))).toHaveText(/\S{15}/)
      // Firefox keeps the choice, and others don't.
      const kept = await page.getByRole("radio", { name: "Passphrase" }).isChecked()
      await expect(kept ? passphrase(page) : password(page)).toBeVisible()
    })
  })

  context("when a person chooses before the page is ready", () => {
    it("makes what they chose", anyScreen, async ({ page }) => {
      const { promise: chosen, resolve: goOn } = Promise.withResolvers<void>()
      await page.route(/\.js$/, async (route) => {
        await chosen
        await route.continue()
      })
      await page.goto("/password-generator", { waitUntil: "commit" })
      await page.getByText("Passphrase", { exact: true }).click()
      goOn()
      await expect(passphrase(page)).toHaveText(/^[a-z]+(-[a-z]+){5,}$/)
    })
  })

  it(
    "asks for the same whatever a person makes, and keeps nothing",
    anyScreen,
    async ({ browser }) => {
      const uses: ((page: Page) => Promise<void>)[] = [
        async () => {},
        choosePassphrase,
        async (page) => {
          await page.getByRole("textbox", { name: "Length" }).fill("9")
          await button(page, "New password").click()
          await toggle(page, "Digits")
          await toggle(page, "Leave out look-alikes")
          await button(page, "Copy").click()
        },
        async (page) => {
          await choosePassphrase(page)
          await page.getByRole("combobox", { name: "Between the words" }).click()
          await page.getByRole("option", { name: "Space" }).click()
          await toggle(page, "Start each word")
          await toggle(page, "End one word")
          await button(page, "New passphrase").click()
          await button(page, "Copy").click()
        },
      ]
      const all = await Promise.all(
        uses.map(async (use) => {
          const page = await browser.newPage()
          await watchClipboard(page, true)
          await watchSecrets(page)
          const shown: string[] = []
          const traces = await tracesOf(page, "/password-generator", async () => {
            await waitForPassword(page)
            await use(page)
            shown.push(...(await secretsOn(page)))
            expect(shown).toContain(await password(page).or(passphrase(page)).innerText())
          })
          await page.close()
          for (const secret of shown) {
            expect(secret.length).toBeGreaterThan(8)
            expect(traces.sent + traces.kept).not.toContain(secret)
          }
          return traces
        }),
      )
      const [first] = all
      expect(first?.asked.filter((path) => path.includes("eff_large_wordlist"))).toHaveLength(1)
      for (const { asked, kept } of all) {
        expect(asked).toEqual(first?.asked)
        expect(kept).toBe(first?.kept)
      }
    },
  )
})
