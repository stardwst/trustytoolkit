import type { Page } from "@playwright/test"

import {
  add,
  button,
  download,
  draw,
  expectNothingSent,
  fromPhone,
  look,
  namesIn,
  place,
  type Upload,
} from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const compress = (page: Page) => button(page, "Compress JPGs").click()

const choose = (page: Page, strength: string) => page.getByText(strength, { exact: true }).click()

describe("Compress JPG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/compress-jpg")
  })

  context("when a person compresses a photo from a phone", () => {
    it("gives a smaller JPG that is upright and doesn't say where it was taken", async ({
      page,
      expectAccessible,
    }) => {
      const photo = fromPhone(await draw(page, "beach.jpeg", { width: 640, height: 480 }))
      await expectNothingSent(page, async () => {
        await add(page, photo)
        await expect(button(page, "Compress JPGs")).toBeEnabled()
        await expectAccessible()
        await compress(page)
        await expect(page.getByText("Your JPG is ready.")).toBeVisible()
        await expect(page.getByText(/^Now .+ smaller$/)).toBeVisible()
        await expectAccessible()
      })
      const result = await download(page)
      expect(result.name).toBe("beach-compressed.jpeg")
      expect(result.mimeType).toBe("image/jpeg")
      expect(result.buffer.length).toBeLessThan(photo.buffer.length * 0.8)
      expect(result.buffer.includes(place)).toBe(false)
      const picture = await look(page, result)
      expect([picture.width, picture.height]).toEqual([480, 640])
      // Turned to the right, what was on top is on the right.
      expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
      expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when a photo has to fit a form's limit", () => {
    it("starts at 200 KB, and gets under what the person enters", anyScreen, async ({ page }) => {
      await add(page, await draw(page, "form.jpg", { width: 1200, height: 900 }))
      await choose(page, "Size limit")
      const limit = page.getByRole("textbox", { name: "Largest size for each photo, in KB" })
      await expect(limit).toHaveValue("200")
      await limit.fill("60")
      await compress(page)
      const result = await download(page)
      expect(result.buffer.length).toBeLessThanOrEqual(60_000)
      expect(result.buffer.length).toBeGreaterThan(40_000)
    })
  })

  context("when a person compresses several photos", () => {
    it("gives all in one ZIP, until a setting changes", anyScreen, async ({ page }) => {
      const size = { width: 300, height: 200 }
      await add(page, await draw(page, "a.jpg", size), await draw(page, "b.jpg", size))
      await compress(page)
      const zip = await download(page, "Download all as ZIP")
      expect(zip.name).toBe("compressed-jpgs.zip")
      expect(namesIn(zip)).toEqual(["a-compressed.jpg", "b-compressed.jpg"])
      await choose(page, "Strong")
      await expect(page.getByRole("link", { name: /^Download/ })).toHaveCount(0)
    })
  })

  context("when some files are something else", () => {
    it("says what they are and which tool takes them, and keeps the others", async ({
      page,
      expectAccessible,
    }) => {
      const size = { width: 300, height: 200 }
      const good = await draw(page, "good.jpg", size)
      const png = await draw(page, "logo.png", size)
      const webp = await draw(page, "card.webp", size)
      await add(
        page,
        good,
        png,
        // Its content decides what a file is.
        { ...png, name: "renamed.jpg", mimeType: "image/jpeg" },
        { ...webp, name: "web.jpg", mimeType: "image/jpeg" },
        {
          name: "iphone.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from("\0\0\0\x18ftypheic\0\0\0\0"),
        },
        { name: "fake.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not an image") },
        { name: "cut.jpg", mimeType: "image/jpeg", buffer: good.buffer.subarray(0, 300) },
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") },
      )
      await expect(page.getByText("logo.png is a PNG.")).toBeVisible()
      await expect(page.getByText("renamed.jpg is a PNG.")).toBeVisible()
      await expect(page.getByText("web.jpg is a WebP image.")).toBeVisible()
      await expect(page.getByText("iphone.jpg is a HEIC photo.")).toBeVisible()
      await expect(page.getByText("fake.jpg is text, not a picture.")).toBeVisible()
      await expect(page.getByText("scan.pdf is a PDF.")).toBeVisible()
      await expect(page.getByText("cut.jpg is damaged")).toBeVisible()
      for (const [name, address, count] of [
        ["Compress PNG", "/compress-png", 2],
        ["Compress Image", "/compress-image", 1],
        ["HEIC to JPG", "/heic-to-jpg", 1],
      ] as const) {
        /* oxlint-disable no-await-in-loop */
        const links = page.getByRole("link", { name })
        await expect(links).toHaveCount(count)
        await expect(links.first()).toHaveAttribute("href", address)
        await expect(links.first()).toHaveAttribute("target", "_blank")
        /* oxlint-enable no-await-in-loop */
      }
      await expectAccessible()
      await compress(page)
      expect((await download(page)).name).toBe("good-compressed.jpg")
    })
  })

  context("when two photos have the same name", () => {
    it("numbers the new ones", anyScreen, async ({ page }) => {
      const first = await draw(page, "same.jpg", { width: 300, height: 200 })
      const second = await draw(page, "same.jpg", { width: 200, height: 300 })
      await add(page, first, second)
      await compress(page)
      await expect(page.getByText("Your JPGs are ready.")).toBeVisible()
      const name = "Download same-compressed (2).jpg"
      // The name that the page asks for. On Ubuntu 26.04, as on GitHub, WebKit saves the space as an
      // underscore. A system library does that, libsoup, which Safari doesn't use.
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute(
        "download",
        "same-compressed (2).jpg",
      )
      expect((await look(page, await download(page, name))).height).toBe(300)
      expect((await download(page, "Download same-compressed.jpg")).name).toBe(
        "same-compressed.jpg",
      )
    })
  })

  context("when the codec can't be fetched", () => {
    it(
      "blames the connection, and works once it is back",
      anyScreen,
      async ({ page, context: browser }) => {
        const photo = await draw(page, "a.jpg", { width: 300, height: 200 })
        await browser.route("**/*.wasm", (route) => route.abort())
        await add(page, photo)
        await compress(page)
        await expect(page.getByText("part of the page didn't load")).toBeVisible()
        await browser.unroute("**/*.wasm")
        await compress(page)
        await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      },
    )
  })

  it(
    "asks the server for the same, whatever is added and chosen",
    anyScreen,
    async ({ page, browser }) => {
      // It opens the page once for each file, for two at a time.
      it.slow()
      const during = (file: Upload, strength: string) =>
        requestsDuring(browser, "/compress-jpg", async (tab) => {
          await add(tab, file)
          await choose(tab, strength)
          await compress(tab)
          await expect(tab.getByText("Your JPG is ready.")).toBeVisible()
        })
      const small = { width: 60, height: 40 }
      const photo = await draw(page, "photo.jpg", small)
      const other = await draw(page, "Звіт.jpg", small)
      const [first, second] = await Promise.all([
        during(photo, "Balanced"),
        // Already under the limit, it is handed back without being written anew.
        during(other, "Size limit"),
      ])
      expect(first.filter((path) => path.endsWith(".wasm"))).toHaveLength(2)
      expect(second).toEqual(first)
      const refused = (buffer: Buffer, reason: string) =>
        requestsDuring(browser, "/compress-jpg", async (tab) => {
          await add(tab, { name: "a.jpg", mimeType: "image/jpeg", buffer })
          await expect(tab.getByText(reason)).toBeVisible()
        })
      const [cut, text] = await Promise.all([
        refused(photo.buffer.subarray(0, 300), "a.jpg is damaged"),
        refused(Buffer.from("?"), "a.jpg is text"),
      ])
      // One that turns out to be broken asks for all of it too, to the end.
      expect(cut).toEqual(first)
      // What isn't taken asks for nothing, as if nothing had been added.
      expect(text).toEqual([])
    },
  )
})
