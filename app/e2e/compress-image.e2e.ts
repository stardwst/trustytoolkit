import type { Page } from "@playwright/test"

import { oddPngs } from "../../image/src/clean/odd.ts"
import {
  add,
  bright,
  broken,
  button,
  download,
  draw,
  expectNothingSent,
  expectSamePicture,
  fromPhone,
  look,
  namesIn,
  owner,
  place,
  expectVeilNotice,
  rough,
  seeThroughWebp,
  telling,
  turnedPng,
  turnedWebp,
  type Upload,
} from "./images.ts"
import { refuse, requestsInEach, strangers } from "./requests.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const animated = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
  ...(["acTL", "IEND"] as const).map((name) =>
    Buffer.concat([Buffer.alloc(4), Buffer.from(name), Buffer.alloc(4)]),
  ),
])

describe("Compress Image", () => {
  it.beforeEach(async ({ page }) => {
    await openTool(page, "/compress-image")
  })

  context("when a person compresses a photo from a phone", () => {
    it("gives a smaller JPG that is upright and doesn't say where it was taken", async ({
      page,
      expectAccessible,
    }) => {
      const photo = fromPhone(await draw(page, "beach.jpg", { width: 640, height: 480 }))
      await expectNothingSent(page, async () => {
        await add(page, photo)
        await expect(button(page, "Compress images")).toBeEnabled()
        await expectAccessible()
        await button(page, "Compress images").click()
        await expect(page.getByText("Your image is ready.")).toBeVisible()
        await expect(page.getByText(/^Now .+ smaller$/)).toBeVisible()
        await expectAccessible()
      })

      const result = await download(page)
      expect(result.name).toBe("beach-compressed.jpg")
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

  context("when a WebP only says how to turn it", () => {
    it("hands it over upright, also where the original would do", anyScreen, async ({ page }) => {
      const size = { width: 320, height: 200, quality: 0.1 }
      const flat = await draw(page, "side.webp", size)
      await add(page, turnedWebp(flat))
      for (const strength of ["Balanced", "Size limit"]) {
        /* oxlint-disable no-await-in-loop */
        await page.getByText(strength, { exact: true }).click()
        await button(page, "Compress images").click()
        const picture = await look(page, await download(page))
        expect([picture.width, picture.height]).toEqual([200, 320])
        expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
        expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
        /* oxlint-enable no-await-in-loop */
      }
    })
  })

  context("when a PNG only says how to turn it", () => {
    it("hands it over upright", anyScreen, async ({ page }) => {
      await add(page, turnedPng(await draw(page, "side.png", { width: 320, height: 200 })))
      await button(page, "Compress images").click()
      const picture = await look(page, await download(page))
      expect([picture.width, picture.height]).toEqual([200, 320])
      expect(picture.at(0.9, 0.5)[1]).toBeGreaterThan(150)
      expect(picture.at(0.1, 0.5)[1]).toBeLessThan(90)
    })
  })

  context("when a PNG only says how to turn it, and can't get smaller", () => {
    it("is upright nevertheless, and the page says what was done", anyScreen, async ({ page }) => {
      const flat = await draw(page, "side.png", { width: 40, height: 20, look: "logo" })
      await add(page, turnedPng(flat))
      for (const strength of ["Light", "Size limit"]) {
        /* oxlint-disable no-await-in-loop */
        await page.getByText(strength, { exact: true }).click()
        await button(page, "Compress images").click()
        const file = await download(page)
        // Nothing is left that a browser could follow or not.
        expect(file.buffer.includes("eXIf")).toBe(false)
        const picture = await look(page, file)
        expect([picture.width, picture.height]).toEqual([20, 40])
        /* oxlint-enable no-await-in-loop */
      }
    })
  })

  context("when a person compresses several images", () => {
    it("gives each on its own and all in one ZIP", anyScreen, async ({ page }) => {
      const photo = await draw(page, "a.jpg", { width: 300, height: 200 })
      await add(
        page,
        photo,
        await draw(page, "b.png", { width: 320, height: 200, look: "logo" }),
        await draw(page, "c.webp", { width: 300, height: 200 }),
      )
      await button(page, "Compress images").click()
      await expect(page.getByText("Your images are ready.")).toBeVisible()
      expect((await download(page, "Download a-compressed.jpg")).buffer.length).toBeLessThan(
        photo.buffer.length,
      )
      const webp = await download(page, "Download c-compressed.webp")
      expect(webp.buffer.subarray(8, 12).toString()).toBe("WEBP")

      const zip = await download(page, "Download all as ZIP")
      expect(zip.name).toBe("compressed-images.zip")
      expect(namesIn(zip)).toEqual(["a-compressed.jpg", "b-compressed.png", "c-compressed.webp"])
    })
  })

  context("when a PNG has transparent parts", () => {
    it("keeps them, at any strength", anyScreen, async ({ page }) => {
      const logo = await draw(page, "logo.png", { width: 400, height: 300, look: "logo" })
      await add(page, logo)
      for (const strength of ["Light", "Strong"]) {
        /* oxlint-disable no-await-in-loop */
        await page.getByText(strength, { exact: true }).click()
        await button(page, "Compress images").click()
        const result = await download(page)
        expect(result.buffer.length).toBeLessThan(logo.buffer.length)
        const picture = await look(page, result)
        expect(picture.at(0, 0)[3]).toBe(0)
        expect(picture.at(0.5, 0.5)[3]).toBe(255)
        expect(picture.at(0.5, 0.5)[0]).toBeGreaterThan(220)
        /* oxlint-enable no-await-in-loop */
      }
    })
  })

  context("when a file has to fit an upload limit", () => {
    it("gets under it, with fewer pixels if need be", async ({ page, expectAccessible }) => {
      await add(page, await draw(page, "form.jpg", { width: 1200, height: 900 }))
      await page.getByRole("radio", { name: "Balanced" }).focus()
      await page.keyboard.press("ArrowRight")
      await page.keyboard.press("ArrowRight")
      const limit = page.getByRole("textbox", { name: "Largest size for each image, in KB" })
      await limit.fill("0")
      await expect(page.getByText("Enter a whole number from 1 to 100000.")).toBeVisible()
      await expect(button(page, "Compress images")).toBeDisabled()
      await expectAccessible()

      await limit.fill("3")
      await button(page, "Compress images").click()
      // It writes the picture about ten times to find the largest that fits.
      await expect(page.getByText(/pixels, to fit the limit/)).toBeVisible({ timeout: 20_000 })
      const result = await download(page)
      expect(result.buffer.length).toBeLessThanOrEqual(3000)
      expect(result.buffer.length).toBeGreaterThan(1500)
      const { width, height } = await look(page, result)
      expect(width).toBeLessThan(1200)
      expect(width / height).toBeCloseTo(4 / 3, 1)
    })
  })

  context("when a setting changes after the work is done", () => {
    it("takes the outdated result away", anyScreen, async ({ page }) => {
      await add(page, await draw(page, "a.jpg", { width: 300, height: 200 }))
      await button(page, "Compress images").click()
      const link = page.getByRole("link", { name: "Download" })
      await expect(link).toBeVisible()
      await page.getByText("Strong", { exact: true }).click()
      await expect(link).toHaveCount(0)
      await expect(button(page, "Compress images")).toBeEnabled()
    })
  })

  context("when an image can't get smaller, and says whose screen it was made on", () => {
    it("hands it back with the same picture, and without that", anyScreen, async ({ page }) => {
      const photo = await telling()
      await add(page, photo)
      await page.getByText("Size limit", { exact: true }).click()
      await button(page, "Compress images").click()
      const result = await download(page)
      expect(photo.buffer.includes(owner)).toBe(true)
      expect(result.buffer.includes(owner)).toBe(false)
      await expectSamePicture(page, photo, result)
    })
  })

  context("when a photo had extra brightness for HDR screens", () => {
    it("says that it can look less bright on them now", anyScreen, async ({ page }) => {
      const notice = page.getByText("It can look less bright on those screens now.")
      await add(page, await telling())
      await button(page, "Compress images").click()
      await expect(page.getByText("Your image is ready.")).toBeVisible()
      await expect(notice).toHaveCount(0)
      await add(page, await bright())
      await button(page, "Compress images").click()
      await expect(page.getByText("Your images are ready.")).toBeVisible()
      await expect(notice).toBeVisible()
    })
  })

  context("when a file has notes that can't be taken out", () => {
    it("says so, rather than hand it back with them", async ({ page, expectAccessible }) => {
      // Under the limit, it would be handed back as it is.
      await add(page, await rough())
      await page.getByText("Size limit", { exact: true }).click()
      await button(page, "Compress images").click()
      await expect(page.getByText("can't be taken out safely. It isn't handed back.")).toBeVisible()
      await expect(page.getByText("too big for this device")).toHaveCount(0)
      await expectAccessible()
    })
  })

  context("when a WebP with see-through parts stays as it is", () => {
    it("says that colors can still be under them", async ({ page, expectAccessible }) => {
      await add(page, seeThroughWebp())
      await page.getByText("Size limit", { exact: true }).click()
      await button(page, "Compress images").click()
      await expect(page.getByText("Already under the limit")).toBeVisible()
      await expectVeilNotice(page)
      await expectAccessible()
    })
  })

  context("when a damaged photo can get smaller", () => {
    it("hands over what it made of its pixels", anyScreen, async ({ page }) => {
      const photo = broken(await draw(page, "a.jpg", { width: 600, height: 400 }))
      await add(page, photo)
      await page.getByText("Light", { exact: true }).click()
      await button(page, "Compress images").click()
      await expect(page.getByText("Your image is ready.")).toBeVisible()
      const { buffer } = await download(page)
      expect(buffer.length).toBeLessThan(photo.buffer.length)
    })
  })

  context("when browsers don't agree on what is see-through in a PNG", () => {
    it("leaves it as this one shows it", anyScreen, async ({ page }) => {
      const files = oddPngs
        .filter(([what]) => what.includes("see-through"))
        .map(([, before], index) => ({
          name: `${index}.png`,
          mimeType: "image/png",
          buffer: Buffer.from(before),
        }))
      await add(page, ...files)
      await page.getByText("Light", { exact: true }).click()
      await button(page, "Compress images").click()
      await expect(page.getByText("Your images are ready.")).toBeVisible()
      let packed = 0
      for (const file of files) {
        /* oxlint-disable no-await-in-loop */
        const name = `Download ${file.name.replace(".", "-compressed.")}`
        const link = page.getByRole("link", { name, exact: true })
        // Without one, the file couldn't get smaller, and there is nothing new to look at.
        if ((await link.count()) === 0) continue
        packed += 1
        // Chromium stops after some twenty downloads, so this reads what the link has.
        const bytes = await link.evaluate(async (element) => {
          const response = await fetch((element as HTMLAnchorElement).href)
          return [...new Uint8Array(await response.arrayBuffer())]
        })
        await expectSamePicture(page, file, { ...file, buffer: Buffer.from(bytes) })
        /* oxlint-enable no-await-in-loop */
      }
      expect(packed).toBeGreaterThan(0)
    })

    it("doesn't settle it for the others when it loses colors", anyScreen, async ({ page }) => {
      const found = oddPngs.find(([what]) => what === "a see-through ff in gray with 1 bits")
      const buffer = Buffer.from(found?.[1] ?? [])
      await add(page, { name: "a.png", mimeType: "image/png", buffer })
      await page.getByText("Strong", { exact: true }).click()
      await button(page, "Compress images").click()
      const result = await download(page)
      const at = result.buffer.indexOf("tRNS")
      expect(result.buffer.readUInt8(25)).toBe(0)
      expect([...result.buffer.subarray(at + 4, at + 6)].some((byte) => byte > 1)).toBe(true)
    })
  })

  context("when a codec can't be fetched", anyScreen, () => {
    it("blames the connection, and works once it is back", async ({ page, context: browser }) => {
      // The page asks for all of them with the first image.
      await browser.route("**/*.wasm", (route) => route.abort())
      await add(page, await draw(page, "a.jpg", { width: 300, height: 200 }))
      await button(page, "Compress images").click()
      await expect(page.getByText("part of the page didn't load")).toBeVisible()
      await browser.unroute("**/*.wasm")
      await button(page, "Compress images").click()
      await expect(page.getByText("Your image is ready.")).toBeVisible()
    })
  })

  context("when some files can't be used", () => {
    it("says why, and keeps the others", async ({ page, expectAccessible }) => {
      const sound = await draw(page, "sound.jpg", { width: 300, height: 200 })
      await add(
        page,
        sound,
        { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not an image") },
        { name: "wave.png", mimeType: "image/png", buffer: animated },
        { name: "cut.jpg", mimeType: "image/jpeg", buffer: sound.buffer.subarray(0, 300) },
        { name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") },
      )
      await expect(page.getByText("fake.png is text, not a picture.")).toBeVisible()
      await expect(page.getByText("wave.png is animated.")).toBeVisible()
      await expect(page.getByText("cut.jpg is damaged")).toBeVisible()
      await expect(page.getByText("scan.pdf is a PDF.")).toBeVisible()
      await expectAccessible()
      await button(page, "Compress images").click()
      expect((await download(page)).name).toBe("sound-compressed.jpg")
    })
  })

  it("asks the server for the same, whatever is added", anyScreen, async ({ page, browser }) => {
    // It opens the page once for each file.
    it.slow()
    const compressed = (file: Upload) => async (tab: Page) => {
      await add(tab, file)
      await button(tab, "Compress images").click()
      await expect(tab.getByText("Your image is ready.")).toBeVisible()
    }
    const size = { width: 60, height: 40 }
    const photo = await draw(page, "photo.jpg", size)
    const [first, ...others] = await requestsInEach(browser, "/compress-image", [
      compressed(photo),
      compressed(await draw(page, "Звіт.png", size)),
      compressed(fromPhone(photo)),
      refuse({ ...photo, buffer: photo.buffer.subarray(0, 300) }),
      ...strangers("fake.jpg", Buffer.from("GIF89a")).map(refuse),
    ])
    expect(first?.filter((path) => path.endsWith(".wasm"))).toHaveLength(5)
    for (const requests of others) expect(requests).toEqual(first)
  })
})

// Without the content security policy, which would stop the request before the check could see it.
describe("the check that nothing is sent", anyScreen, () => {
  it.use({ bypassCSP: true })

  it("fails on a request to another origin, from the page or a worker", async ({ page }) => {
    await openTool(page, "/compress-image")
    await page.context().route("https://elsewhere.test/**", (route) => route.fulfill({ body: "" }))
    const ask = "fetch('https://elsewhere.test/?name=beach.jpg', { mode: 'no-cors' })"
    // A file of its own, as WebKit holds a worker made on the page to the page's policy regardless.
    await page.context().route("**/ask.js", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `${ask}.then(() => postMessage(0))`,
      }),
    )
    const inWorker = `new Promise((resolve, reject) => {
      const worker = new Worker("/ask.js")
      worker.addEventListener("message", resolve)
      worker.addEventListener("error", () => reject(new Error("The worker didn't start.")))
    })`
    for (const script of [ask, inWorker]) {
      /* oxlint-disable no-await-in-loop */
      const check = expectNothingSent(page, async () => {
        await page.evaluate(script)
      })
      await expect(check).rejects.toThrow("elsewhere.test")
      /* oxlint-enable no-await-in-loop */
    }
  })
})
