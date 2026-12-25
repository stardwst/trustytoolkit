import { writeFile } from "node:fs/promises"

import { PDFDocument, PDFRawStream } from "@cantoo/pdf-lib"
import type { Page, PlaywrightWorkerArgs, TestInfo } from "@playwright/test"

import { decode } from "../../tools/gif-maker/src/gif/decode.fixture.ts"
import { add, button, download, look, taggedWebp, type Upload } from "./images.ts"
import { displayP3, pngOf, srgbProfile, withTables } from "./png.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

/**
 * Firefox as it is on a computer whose screen has a color profile, which the one of the tests lacks.
 * It then fits pictures to the screen when a page decodes them. With a `mode` of 1, a choice in its
 * hidden settings, it does so with all that is drawn, and with 2 only with what has a profile.
 */
const onScreen = async (
  playwright: PlaywrightWorkerArgs["playwright"],
  info: TestInfo,
  mode: 1 | 2,
  use: (page: Page) => Promise<void>,
) => {
  const profile = info.outputPath("screen.icc")
  await writeFile(profile, displayP3())
  const browser = await playwright.firefox.launch({
    firefoxUserPrefs: {
      "gfx.color_management.mode": mode,
      "gfx.color_management.display_profile": profile,
      // It would show a WebP otherwise, instead of saving it.
      "browser.download.viewableInternally.enabledTypes": "",
    },
  })
  try {
    await use(await browser.newPage({ baseURL: info.project.use.baseURL ?? "" }))
  } finally {
    await browser.close()
  }
}

const green = [120, 160, 80, 255] as const
/** The same numbers are another green if they are for Display P3: it has less red and blue. */
const wideGreen = [108, 161, 67]

const size = { width: 60, height: 40 }
const pngWith = (name: string, colors?: Buffer) => pngOf(name, { ...size, at: () => green, colors })

/** The color fills its middle. What is around it is rough, so that the file can still get smaller. */
const webpWith = async (page: Page, name: string, profile: Buffer): Promise<Upload> => {
  const text = await page.evaluate(async (color) => {
    const [width, height] = [240, 160]
    const image = new ImageData(width, height)
    for (let index = 0; index < width * height; index += 1) {
      const [x, y] = [index % width, Math.floor(index / width)]
      const isMiddle = x > 60 && x < 180 && y > 40 && y < 120
      const light = 100 + ((index * 7919) % 61)
      image.data.set(isMiddle ? color : [light, light, light, 255], index * 4)
    }
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext("2d")!.putImageData(image, 0, 0)
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.95 })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    return Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")
  }, green)
  const file = { name, mimeType: "image/webp", buffer: Buffer.from(text, "latin1") }
  return taggedWebp(file, profile)
}

type Work = {
  path: string
  /** Has the tool work on one picture, and gives its color in the result. */
  run: (page: Page, file: Upload, plain: Page) => Promise<number[]>
  notice: string
  kind: "png" | "webp"
}

const middle = async (page: Page, file: Upload) => (await look(page, file)).at(0.5, 0.5)

const works: Record<string, Work> = {
  "Crop Image": {
    path: "/crop-image",
    kind: "png",
    notice: "This browser fits the colors of this image to your screen",
    run: async (page, file, plain) => {
      await add(page, file)
      await expect(page.getByRole("img", { name: `The image ${file.name}` })).toBeVisible()
      await page.getByRole("textbox", { name: "Width", exact: true }).fill("30")
      await button(page, "Crop image").click()
      return middle(plain, await download(page))
    },
  },
  "Resize Image": {
    path: "/resize-image",
    kind: "png",
    notice: "This browser fits the colors of an image to your screen",
    run: async (page, file, plain) => {
      await add(page, file)
      await page.getByRole("textbox", { name: "Width", exact: true }).fill("30")
      await button(page, "Resize images").click()
      return middle(plain, await download(page))
    },
  },
  "Compress Image": {
    path: "/compress-image",
    kind: "webp",
    notice: "This browser fits its colors to your screen",
    run: async (page, file, plain) => {
      await add(page, file)
      await page.getByText("Strong", { exact: true }).click()
      await button(page, "Compress images").click()
      return middle(plain, await download(page))
    },
  },
  "WebP to PDF": {
    path: "/webp-to-pdf",
    kind: "webp",
    notice: "This browser fits the colors of c.webp to your screen",
    run: async (page, file, plain) => {
      await add(page, file)
      await button(page, "Create PDF").click()
      const doc = await PDFDocument.load((await download(page)).buffer)
      const picture = doc.context
        .enumerateIndirectObjects()
        .flatMap(([, object]) => (object instanceof PDFRawStream ? [object] : []))
        .find(({ dict }) => dict.toString().includes("/DCTDecode"))
      const buffer = Buffer.from(picture?.contents ?? [])
      return middle(plain, { name: "page.jpg", mimeType: "image/jpeg", buffer })
    },
  },
  "GIF Maker": {
    path: "/gif-maker",
    kind: "png",
    notice: "This browser fits the colors of some of these pictures to your screen",
    run: async (page, file) => {
      await add(page, file, pngWith("other.png"))
      await button(page, "Create GIF").click()
      const { frames } = decode((await download(page)).buffer)
      const start = (20 * size.width + 30) * 4
      return [...(frames[0]?.pixels.subarray(start, start + 4) ?? [])]
    },
  },
}

/** A photo's format changes a color by next to nothing. */
const near = (color: number[], wanted: readonly number[]) =>
  wanted.slice(0, 3).every((value, at) => Math.abs((color[at] ?? 0) - value) <= 3)

describe("A picture in Firefox on a screen with a color profile", () => {
  it.skip(({ browserName }) => browserName !== "firefox", "Only Firefox fits pictures to screens.")

  for (const [tool, { path, kind, notice, run }] of Object.entries(works)) {
    for (const mode of [2, 1] as const) {
      context(`when ${tool} works on it, with mode ${mode}`, anyScreen, () => {
        it("keeps its colors, or says that it can't", async ({ page: plain, playwright }, info) => {
          await openTool(plain, path)
          const make = (name: string, profile: Buffer) =>
            kind === "png"
              ? pngWith(`${name}.png`, profile)
              : webpWith(plain, `${name}.webp`, profile)
          await onScreen(playwright, info, mode, async (page) => {
            const said = page.getByText(notice)
            await openTool(page, path)
            const usual = await run(page, await make("a", srgbProfile()), plain)
            expect(near(usual, green), `${usual}`).toBe(true)
            await openTool(page, path)
            const wide = await run(page, await make("b", displayP3()), plain)
            expect(near(wide, wideGreen), `${wide}`).toBe(true)
            await expect(said).toHaveCount(0)
            await openTool(page, path)
            await run(page, await make("c", withTables()), plain)
            await expect(said).toBeVisible()
          })
        })
      })
    }
  }
})
