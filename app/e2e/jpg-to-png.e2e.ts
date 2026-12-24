import {
  add,
  download,
  draw,
  expectNothingSent,
  fromPhone,
  look,
  namesIn,
  place,
  saved,
  type Upload,
} from "./images.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const jpg = (name: string, buffer: Buffer): Upload => ({ name, mimeType: "image/jpeg", buffer })

const png = Buffer.from("\x89PNG\r\n\x1a\n", "latin1")
const webp = Buffer.from("RIFF\x04\0\0\0WEBP", "latin1")
const heic = Buffer.from("\0\0\0\x18ftypheic\0\0\0\0")

const hidden = "The PNGs don't have the date, location and camera details of your photos."

describe("JPG to PNG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/jpg-to-png")
  })

  context("when a person adds a photo from a phone", () => {
    it("gives them an upright PNG that looks the same, without its details", async ({
      page,
      expectAccessible,
    }) => {
      const photo = fromPhone(await draw(page, "beach.jpg", { width: 320, height: 240 }))
      await expectNothingSent(page, async () => {
        await add(page, photo)
        await expect(page.getByText("Your PNG is ready.")).toBeVisible()
      })
      await expect(page.getByText("The PNG is larger, and looks no better")).toBeVisible()
      await expect(page.getByText(hidden)).toBeVisible()
      await expectAccessible()

      const result = await download(page, "Download PNG")
      expect(result.name).toBe("beach.png")
      expect(result.buffer.subarray(1, 4).toString()).toBe("PNG")
      expect(result.buffer.includes(place)).toBe(false)
      expect(result.buffer.includes("eXIf")).toBe(false)
      const [before, after] = [await look(page, photo), await look(page, result)]
      expect([after.width, after.height]).toEqual([240, 320])
      const places = Array.from({ length: 25 }, (_, at) => [(at % 5) / 4, Math.floor(at / 5) / 4])
      for (const [x = 0, y = 0] of places) {
        const expected = before.at(x, y)
        // Browsers and the page's own decoder may round a color differently.
        after.at(x, y).forEach((value, channel) => {
          expect(Math.abs(value - (expected[channel] ?? 0))).toBeLessThan(12)
        })
      }
    })
  })

  context("when a photo has no details", () => {
    it("says nothing about them", anyScreen, async ({ page }) => {
      await add(page, await draw(page, "plain.jpeg", { width: 60, height: 40 }))
      expect((await download(page, "Download PNG")).name).toBe("plain.png")
      await expect(page.getByText(hidden)).toHaveCount(0)
    })
  })

  context("when a person adds several photos", () => {
    it("gives them each PNG, or all in one ZIP", async ({ page, expectAccessible }) => {
      const size = { width: 60, height: 40 }
      await add(page, await draw(page, "a.jpg", size), await draw(page, "b.jpg", size))
      await expect(page.getByText("2 PNGs are ready.")).toBeVisible()
      await expectAccessible()
      expect((await download(page, "Download b.png")).name).toBe("b.png")
      const zip = await saved(page, page.getByRole("button", { name: "Download all as ZIP" }))
      expect(zip.name).toBe("png-photos.zip")
      expect(namesIn(zip)).toEqual(["a.png", "b.png"])
    })
  })

  context("when some files can't be converted", () => {
    it("says why and which tool takes them, and converts the others", async ({
      page,
      expectAccessible,
    }) => {
      const good = await draw(page, "good.jpg", { width: 60, height: 40 })
      await add(
        page,
        good,
        jpg("cut.jpg", good.buffer.subarray(0, 300)),
        jpg("notes.jpg", Buffer.from("not an image")),
        jpg("logo.jpg", png),
        jpg("sticker.jpg", webp),
        { name: "card.png", mimeType: "image/png", buffer: png },
        { name: "iphone.heic", mimeType: "image/heic", buffer: heic },
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") },
      )
      await expect(page.getByText("Your PNG is ready.")).toBeVisible()
      await expect(page.getByText("cut.jpg is damaged")).toBeVisible()
      await expect(page.getByText("notes.jpg is text, not a picture.")).toBeVisible()
      await expect(page.getByText("scan.pdf is a PDF.")).toBeVisible()
      await expect(page.getByText("logo.jpg is already a PNG")).toBeVisible()
      await expect(page.getByText("card.png is already a PNG")).toBeVisible()
      await expect(page.getByRole("link", { name: "WebP to PNG" })).toHaveAttribute(
        "href",
        "/webp-to-png",
      )
      await expect(page.getByRole("link", { name: "HEIC to PNG" })).toHaveAttribute(
        "href",
        "/heic-to-png",
      )
      await expectAccessible()
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ page, browser }) => {
    // It opens the page once for each file, for two at a time.
    it.slow()
    const during = (file: Upload, outcome: string) =>
      requestsDuring(browser, "/jpg-to-png", async (tab) => {
        await add(tab, file)
        await expect(tab.getByText(outcome)).toBeVisible()
      })
    const size = { width: 60, height: 40 }
    const photo = await draw(page, "photo.jpg", size)
    const other = fromPhone(await draw(page, "Звіт.jpg", size))
    const [first, second] = await Promise.all([
      during(photo, "Your PNG is ready."),
      during(other, "Your PNG is ready."),
    ])
    expect(first.filter((path) => path.endsWith(".wasm"))).toHaveLength(1)
    expect(second).toEqual(first)
    const [cut, fake] = await Promise.all([
      during(jpg("cut.jpg", other.buffer.subarray(0, 300)), "cut.jpg is damaged"),
      during(jpg("fake.jpg", webp), "fake.jpg is a WebP image."),
    ])
    // One that turns out to be broken asks for all of it too, to the end.
    expect(cut).toEqual(first)
    // What isn't taken asks for nothing, as if nothing had been added.
    expect(fake).toEqual([])
  })
})
