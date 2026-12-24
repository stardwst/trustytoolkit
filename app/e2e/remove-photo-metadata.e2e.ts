import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import {
  add,
  button,
  damaged,
  download,
  draw,
  erased,
  expectNothingSent,
  expectVeilNotice,
  look,
  namesIn,
  seeThroughWebp,
  turnedPng,
  turnedWebp,
  type Upload,
} from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const fixture = async (name: string, mimeType = "image/jpeg"): Promise<Upload> => ({
  name,
  mimeType,
  buffer: await readFile(new URL(`../../image/fixtures/${name}`, import.meta.url)),
})

/** A phone on its side took it, and noted the place, the date, its name and its serial number. */
const phone = await fixture("phone.jpg")
const screen = await fixture("screen.jpg")
const plain = await fixture("plain.jpg")
const heic = await fixture("phone.heic", "image/heic")

/** Is in the phone's name, serial number and notes. */
const secret = "Zq7Hidden"

/** The same photo, held in another of the eight ways. */
const held = (orientation: number): Upload => {
  const buffer = Buffer.from(phone.buffer)
  const entry = buffer.indexOf(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1]))
  buffer.writeUInt16BE(orientation, entry + 8)
  return { ...phone, name: `held-${orientation}.jpg`, buffer }
}

/** Two EXIF blocks that disagree: the first says to turn the photo to the right, the other around. */
const undecided = (): Upload => {
  const [first, second] = [held(6), held(3)].map(({ buffer }) =>
    buffer.subarray(2, 4 + buffer.readUInt16BE(4)),
  )
  const parts = [plain.buffer.subarray(0, 2), first!, second!, plain.buffer.subarray(2)]
  return { ...phone, name: "undecided.jpg", buffer: Buffer.concat(parts) }
}

const cleanAll = async (page: Page) => {
  await button(page, "Remove hidden details").click()
  await expect(page.getByText(/^Your photos? (is|are) ready\.$/)).toBeVisible()
}

/** All of a picture's pixels as this browser shows them. */
const pixels = async (page: Page, file: Upload): Promise<number[]> => {
  const { width, height, at } = await look(page, file)
  const across = Array.from({ length: 24 }, (_, index) => index / 23)
  return [width, height, ...across.flatMap((y) => across.flatMap((x) => at(x, y)))]
}

/**
 * Cleans the photos and compares how each looks before and after. No more than ten at a time, as
 * Chromium drops what a page downloads beyond that within a second.
 */
const expectSame = async (page: Page, photos: readonly Upload[]) => {
  await add(page, ...photos)
  await cleanAll(page)
  for (const photo of photos) {
    /* oxlint-disable no-await-in-loop */
    const result = await download(page, `Download ${photo.name.replace(".", "-clean.")}`)
    expect(result.buffer.includes(secret)).toBe(false)
    expect(await pixels(page, result), photo.name).toEqual(await pixels(page, photo))
    /* oxlint-enable no-await-in-loop */
  }
}

describe("Remove Photo Metadata", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/remove-photo-metadata")
  })

  context("when a person adds a photo from a phone", () => {
    it("shows what it says about them, and hands back the picture without it", async ({
      page,
      expectAccessible,
    }) => {
      await expectNothingSent(page, async () => {
        await add(page, phone)
        await expect(page.getByText("Found in this photo:")).toBeVisible()
        await expect(page.getByText("Location: 52.5000, -21.2500")).toBeVisible()
        await expect(page.getByText(`Camera or phone: Trusted ${secret}`)).toBeVisible()
        await expect(page.getByText("Date and time: May 3, 2024")).toBeVisible()
        await expect(page.getByText("Serial number: yes")).toBeVisible()
        await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0)
        await expectAccessible()

        await cleanAll(page)
        await expect(page.getByText("Taken out:")).toBeVisible()
        await expect(
          page.getByText("Left in the file: the picture and which way up it is."),
        ).toBeVisible()
        await expectAccessible()
      })

      const result = await download(page)
      expect(result.name).toBe("phone-clean.jpg")
      expect(result.buffer.includes(secret)).toBe(false)
      expect(await pixels(page, result)).toEqual(await pixels(page, phone))
      expect(await look(page, result)).toMatchObject({ width: 32, height: 48 })
    })

    it("finds nothing in the new file", anyScreen, async ({ page }) => {
      await add(page, phone)
      await cleanAll(page)
      const result = await download(page)
      await openTool(page, "/remove-photo-metadata")
      await add(page, result)
      await expect(page.getByText("No hidden details found.")).toBeVisible()
      await cleanAll(page)
      await expect(page.getByText("There were no hidden details to take out.")).toBeVisible()
      expect((await download(page)).buffer).toEqual(result.buffer)
    })
  })

  context("when a photo has to be turned", anyScreen, () => {
    it("looks the same in this browser as before, whichever way it was held", async ({ page }) => {
      const photos = [1, 2, 3, 4, 5, 6, 7, 8].map(held)
      await expectSame(page, photos)
      // They really were turned, each in its own way.
      const ways = new Set<string>()
      // oxlint-disable-next-line no-await-in-loop
      for (const photo of photos) ways.add(String(await pixels(page, photo)))
      expect(ways.size).toBe(8)
    })

    it("looks the same as a PNG, a WebP, or with two notes that disagree", async ({ page }) => {
      const flat = { width: 48, height: 32 }
      await expectSame(page, [
        undecided(),
        turnedPng(await draw(page, "side.png", flat)),
        turnedWebp(await draw(page, "side.webp", flat)),
      ])
    })
  })

  context("when the color profile names somebody's screen", () => {
    it("takes the name out and keeps the colors", anyScreen, async ({ page }) => {
      await add(page, screen)
      await expect(
        page.getByText("Screen or program named in the color profile: Ann's screen"),
      ).toBeVisible()
      await cleanAll(page)
      const result = await download(page)
      const colors = await pixels(page, result)
      expect(colors).toEqual(await pixels(page, screen))
      expect(colors).not.toEqual(await pixels(page, plain))
      expect(result.buffer.includes("A\0n\0n")).toBe(false)
    })
  })

  context("when a person adds several photos of different kinds", () => {
    it("gives each on its own and all in one ZIP", async ({ page, expectAccessible }) => {
      const names = ["a.jpg", "b.png", "c.webp"]
      const drawn = await Promise.all(
        names.map((name) => draw(page, name, { width: 60, height: 40 })),
      )
      await add(page, ...drawn, heic)
      await expect(page.getByText("Location: 52.5000, -21.2500")).toBeVisible()
      await cleanAll(page)
      await expectAccessible()
      const photo = await download(page, "Download phone-clean.heic")
      expect(photo.buffer.subarray(4, 12).toString()).toBe("ftypheic")
      expect(photo.buffer.includes(secret)).toBe(false)

      const zip = await download(page, "Download all as ZIP")
      expect(zip.name).toBe("clean-photos.zip")
      expect(namesIn(zip)).toEqual([
        "a-clean.jpg",
        "b-clean.png",
        "c-clean.webp",
        "phone-clean.heic",
      ])
    })
  })

  context("when a photo is added after the others are done", () => {
    it("takes the outdated download away", anyScreen, async ({ page }) => {
      await add(page, phone)
      await cleanAll(page)
      await add(page, screen)
      await expect(page.getByText("Ann's screen")).toBeVisible()
      await expect(page.getByRole("link", { name: "Download all as ZIP" })).toHaveCount(0)
      await cleanAll(page)
      await expect(page.getByRole("link", { name: "Download all as ZIP" })).toBeVisible()
    })
  })

  context("when colors are hidden under see-through parts", () => {
    it("takes them out of a PNG, which looks the same", async ({ page, expectAccessible }) => {
      const before = erased()
      await add(page, before)
      await expect(page.getByText("Colors hidden under see-through parts: yes")).toBeVisible()
      await cleanAll(page)
      const after = await download(page)
      expect(await pixels(page, after)).toEqual(await pixels(page, before))
      expect(after.buffer.equals(before.buffer)).toBe(false)
      await expect(page.getByText("Colors can still be under them")).toHaveCount(0)
      await expectAccessible()
    })

    it("says that they can still be in a WebP", async ({ page, expectAccessible }) => {
      await add(page, seeThroughWebp())
      await cleanAll(page)
      await expectVeilNotice(page)
      await expectAccessible()
    })
  })

  context("when a file's name has a date in it", () => {
    it("says that the name stays", anyScreen, async ({ page }) => {
      await add(page, { ...phone, name: "IMG_20240503_140509.jpg" })
      await expect(page.getByText("Some file names seem to contain a date.")).toBeVisible()
    })
  })

  context("when some files can't be used", () => {
    it("says why, and keeps the others", async ({ page, expectAccessible }) => {
      await add(
        page,
        phone,
        { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not a photo") },
        { ...plain, name: "cut.jpg", buffer: plain.buffer.subarray(0, 900) },
        await damaged(),
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") },
      )
      await expect(page.getByText("fake.png isn't a JPG, PNG, WebP or HEIC photo.")).toBeVisible()
      await expect(page.getByText("cut.jpg is damaged")).toBeVisible()
      await expect(page.getByText("damaged.jpg is damaged")).toBeVisible()
      await expect(page.getByText("scan.pdf isn't a JPG, PNG, WebP or HEIC photo.")).toBeVisible()
      await expectAccessible()
      await cleanAll(page)
      expect((await download(page)).name).toBe("phone-clean.jpg")
    })
  })

  context("when the tool's own code can't be fetched", anyScreen, () => {
    it("blames the connection, keeps the list, and works once it is back", async ({
      page,
      context: browser,
    }) => {
      await browser.route(/\/_astro\/worker[^/]*\.js$/, (route) => route.abort())
      await add(page, phone)
      await expect(page.getByText("The tool couldn't be loaded.")).toBeVisible()
      await browser.unroute(/\/_astro\/worker[^/]*\.js$/)
      await button(page, "Try again").click()
      await expect(page.getByText("Found in this photo:")).toBeVisible()
    })
  })

  context("when a person only uses the keyboard", () => {
    it("can remove the details and save the photo", async ({ page }) => {
      await add(page, phone)
      await expect(page.getByText("Found in this photo:")).toBeVisible()
      await button(page, "Remove hidden details").focus()
      await page.keyboard.press("Enter")
      const saved = page.waitForEvent("download")
      await page.getByRole("link", { name: "Download", exact: true }).press("Enter")
      expect((await saved).suggestedFilename()).toBe("phone-clean.jpg")
    })
  })

  context("whatever kind of photo it is, and whatever is found in it", anyScreen, () => {
    it("asks the server for the same, so that it learns nothing about the photo", async ({
      page,
    }) => {
      const strange = { ...plain, name: "Звіт 写真 20240503.jpg" }
      const drawn = [
        await draw(page, "a.png", { width: 60, height: 40 }),
        await draw(page, "b.webp", { width: 60, height: 40 }),
      ]
      const asked: string[][] = []
      for (const photo of [plain, phone, screen, strange, ...drawn, heic]) {
        /* oxlint-disable no-await-in-loop */
        const paths: string[] = []
        const note = (request: { url: () => string }) => {
          const { protocol, pathname, search } = new URL(request.url())
          if (protocol.startsWith("http")) paths.push(pathname + search)
        }
        await openTool(page, "/remove-photo-metadata")
        await page.waitForLoadState("networkidle")
        page.context().on("request", note)
        await add(page, photo)
        await expect(button(page, "Remove hidden details")).toBeEnabled()
        await cleanAll(page)
        await download(page)
        page.context().off("request", note)
        asked.push(paths)
        /* oxlint-enable no-await-in-loop */
      }
      expect(asked[0]).toEqual([expect.stringMatching(/^\/_astro\/worker[^/?]*\.js$/)])
      for (const paths of asked) expect(paths).toEqual(asked[0])
    })
  })
})
