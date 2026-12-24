import {
  add,
  download,
  draw,
  expectNothingSent,
  look,
  namesIn,
  saved,
  turnedPng,
  type Upload,
} from "./images.ts"
import { hideCanvas } from "./pictures.ts"
import { requestsDuring } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const png = (name: string, buffer: Buffer): Upload => ({ name, mimeType: "image/png", buffer })

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0])
const webp = Buffer.from("RIFF\x04\0\0\0WEBP", "latin1")
const heic = Buffer.from("\0\0\0\x18ftypheic\0\0\0\0")

const white = "An image has see-through areas. They are white now"

describe("PNG to JPG", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/png-to-jpg")
  })

  context("when a person adds a photo that was saved as PNG", () => {
    it("gives them a JPG of the same size and colors", async ({ page, expectAccessible }) => {
      const photo = await draw(page, "beach.png", { width: 640, height: 480 })
      await expectNothingSent(page, async () => {
        await add(page, photo)
        await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      })
      await expect(page.getByText(white)).toHaveCount(0)
      await expectAccessible()
      const result = await download(page, "Download JPG")
      expect(result.name).toBe("beach.jpg")
      expect(result.mimeType).toBe("image/jpeg")
      const picture = await look(page, result)
      expect([picture.width, picture.height]).toEqual([640, 480])
      expect(picture.at(0.5, 0.1)[1]).toBeGreaterThan(170)
      expect(picture.at(0.5, 0.9)[1]).toBeLessThan(70)
    })
  })

  context("when an image has see-through areas", () => {
    it("makes them white, and says so", async ({ page, expectAccessible }) => {
      await add(page, await draw(page, "logo.png", { width: 200, height: 100, look: "logo" }))
      await expect(page.getByText(white)).toBeVisible()
      await expectAccessible()
      const picture = await look(page, await download(page, "Download JPG"))
      expect(picture.at(0, 0).every((value) => value > 250)).toBe(true)
      expect(picture.at(0.5, 0.5)[0]).toBeGreaterThan(220)
      expect(picture.at(0.5, 0.5)[1]).toBeLessThan(40)
    })
  })

  context("when a PNG says that it is sideways", () => {
    it("gives them an upright JPG", anyScreen, async ({ page }) => {
      await add(page, turnedPng(await draw(page, "scan.png", { width: 160, height: 80 })))
      const picture = await look(page, await download(page, "Download JPG"))
      expect([picture.width, picture.height]).toEqual([80, 160])
      // Turned to the right, what was on top is on the right.
      expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
      expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when the browser hides what is on a canvas", () => {
    it("still gives them the picture, and not noise", anyScreen, async ({ page }) => {
      const photo = await draw(page, "beach.png", { width: 200, height: 100 })
      await hideCanvas(page)
      await openTool(page, "/png-to-jpg")
      await add(page, photo)
      const file = await download(page, "Download JPG")
      const picture = await look(page, file)
      expect(picture.at(0.5, 0.1)[1]).toBeGreaterThan(170)
      expect(picture.at(0.5, 0.9)[1]).toBeLessThan(70)
    })
  })

  context("when a person adds several images", () => {
    it("gives them each JPG, or all in one ZIP", async ({ page, expectAccessible }) => {
      const size = { width: 60, height: 40 }
      await add(page, await draw(page, "a.png", size), await draw(page, "b.png", size))
      await expect(page.getByText("2 JPGs are ready.")).toBeVisible()
      await expectAccessible()
      expect((await download(page, "Download b.jpg")).name).toBe("b.jpg")
      const zip = await saved(page, page.getByRole("button", { name: "Download all as ZIP" }))
      expect(zip.name).toBe("jpg-images.zip")
      expect(namesIn(zip)).toEqual(["a.jpg", "b.jpg"])
    })
  })

  context("when some files can't be converted", () => {
    it("says why and which tool takes them, and converts the others", async ({
      page,
      expectAccessible,
    }) => {
      const good = await draw(page, "good.png", { width: 60, height: 40 })
      await add(
        page,
        good,
        png("cut.png", good.buffer.subarray(0, 200)),
        png("notes.png", Buffer.from("not an image")),
        png("photo.png", jpeg),
        png("sticker.png", webp),
        { name: "beach.jpg", mimeType: "image/jpeg", buffer: jpeg },
        { name: "iphone.heic", mimeType: "image/heic", buffer: heic },
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") },
      )
      await expect(page.getByText("Your JPG is ready.")).toBeVisible()
      await expect(page.getByText("cut.png is damaged.")).toBeVisible()
      await expect(page.getByText("notes.png is text, not a picture.")).toBeVisible()
      await expect(page.getByText("scan.pdf is a PDF.")).toBeVisible()
      await expect(page.getByText("photo.png is already a JPG")).toBeVisible()
      await expect(page.getByText("beach.jpg is already a JPG")).toBeVisible()
      await expect(page.getByRole("link", { name: "WebP to JPG" })).toHaveAttribute(
        "href",
        "/webp-to-jpg",
      )
      await expect(page.getByRole("link", { name: "HEIC to JPG" })).toHaveAttribute(
        "href",
        "/heic-to-jpg",
      )
      await expectAccessible()
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ page, browser }) => {
    // It opens the page once for each file, for two at a time.
    it.slow()
    const during = (file: Upload, outcome: string) =>
      requestsDuring(browser, "/png-to-jpg", async (tab) => {
        await add(tab, file)
        await expect(tab.getByText(outcome)).toBeVisible()
      })
    const size = { width: 60, height: 40 }
    const photo = await draw(page, "photo.png", size)
    const logo = await draw(page, "Звіт.png", { ...size, look: "logo" })
    const [first, second] = await Promise.all([
      during(photo, "Your JPG is ready."),
      during(logo, "Your JPG is ready."),
    ])
    expect(first).not.toEqual([])
    expect(second).toEqual(first)
    const [cut, fake] = await Promise.all([
      during(png("cut.png", logo.buffer.subarray(0, 100)), "cut.png is damaged."),
      during(png("fake.png", webp), "fake.png is a WebP image."),
    ])
    expect(cut).toEqual(first)
    // What isn't taken asks for nothing, as if nothing had been added.
    expect(fake).toEqual([])
  })
})
