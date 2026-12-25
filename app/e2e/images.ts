import { readFile } from "node:fs/promises"
import { crc32 } from "node:zlib"

import type { Locator, Page } from "@playwright/test"

import { transparent } from "../../image/src/clean/fixtures.ts"
import { oddHidden, unclear } from "../../image/src/clean/odd.ts"
import { expect } from "./test.ts"

export type Upload = { name: string; mimeType: string; buffer: Buffer }

type Drawing = {
  width: number
  height: number
  /** `photo` has fine detail all over, and `logo` a red disc on a transparent ground. */
  look?: "photo" | "logo"
  /** From 0 to 1, for JPG and WebP. */
  quality?: number
}

/** An image drawn in the browser, so that the tests need no files of their own. */
export const draw = async (
  page: Page,
  name: string,
  { width, height, look = "photo", quality = 0.95 }: Drawing,
): Promise<Upload> => {
  const ending = name.split(".").at(-1)
  const mimeType = `image/${ending === "jpg" ? "jpeg" : ending}`
  const text = await page.evaluate(
    async (drawing) => {
      const canvas = new OffscreenCanvas(drawing.width, drawing.height)
      const brush = canvas.getContext("2d")!
      if (drawing.look === "logo") {
        const ground = brush.createRadialGradient(
          ...([drawing.width / 2, drawing.height / 2, 0] as const),
          ...([drawing.width / 2, drawing.height / 2, drawing.height / 2] as const),
        )
        ground.addColorStop(0, "rgb(255 0 0)")
        ground.addColorStop(0.6, "rgb(200 40 0)")
        ground.addColorStop(1, "rgb(200 40 0 / 0)")
        brush.fillStyle = ground
        brush.fillRect(0, 0, drawing.width, drawing.height)
      } else {
        const image = brush.createImageData(drawing.width, drawing.height)
        for (let index = 0; index < image.data.length; index += 4) {
          const pixel = index / 4
          // The upper half is light and the lower one dark, so that a turned photo can be told.
          const light = pixel < (drawing.width * drawing.height) / 2 ? 190 : 50
          const grain = ((pixel * 7919) % 61) - 30
          image.data.set([light + grain, light, light - grain, 255], index)
        }
        brush.putImageData(image, 0, 0)
      }
      const blob = await canvas.convertToBlob({ type: drawing.mimeType, quality: drawing.quality })
      const reader = new FileReader()
      return new Promise<string>((resolve) => {
        reader.addEventListener("load", () => resolve(String(reader.result)))
        reader.readAsDataURL(blob)
      })
    },
    { width, height, look, quality, mimeType },
  )
  return { name, mimeType, buffer: Buffer.from(text.slice(text.indexOf(",") + 1), "base64") }
}

export const place = "52.2297 N 21.0122 E"

/** The same JPG as a phone writes it: with the place, and held so that it has to be turned. */
export const fromPhone = ({ buffer, ...file }: Upload, orientation = 6): Upload => {
  const tiff = Buffer.concat([
    Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1]),
    Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]),
    Buffer.from(place),
  ])
  const data = Buffer.concat([Buffer.from("Exif\0\0"), tiff])
  const head = Buffer.from([0xff, 0xe1, 0, data.length + 2])
  return {
    ...file,
    buffer: Buffer.concat([buffer.subarray(0, 2), head, data, buffer.subarray(2)]),
  }
}

const riffChunk = (name: string, data: Buffer): Buffer => {
  const head = Buffer.alloc(8)
  head.write(name)
  head.writeUInt32LE(data.length, 4)
  return Buffer.concat([head, data, Buffer.alloc(data.length % 2)])
}

/**
 * The parts of a WebP with the header in front that says which there are. Some browsers write it for
 * every WebP, and some only when it is needed.
 */
const withWebpHeader = (parts: Buffer): Buffer => {
  const first = parts.toString("latin1", 0, 4)
  if (first === "VP8X") return Buffer.from(parts)
  if (first !== "VP8 ") throw new Error(`The WebP starts with ${first}.`)
  const header = Buffer.alloc(10)
  // The size of the picture, where it starts, takes 14 bits for each side.
  header.writeUIntLE((parts.readUInt16LE(14) & 0x3fff) - 1, 4, 3)
  header.writeUIntLE((parts.readUInt16LE(16) & 0x3fff) - 1, 7, 3)
  return Buffer.concat([riffChunk("VP8X", header), parts])
}

/** A WebP with a color profile, which says what its numbers stand for. */
export const taggedWebp = ({ buffer, ...file }: Upload, profile: Buffer): Upload => {
  const parts = withWebpHeader(buffer.subarray(12))
  parts.writeUInt8(parts.readUInt8(8) | 32, 8)
  // It comes right after the header.
  const whole = [parts.subarray(0, 18), riffChunk("ICCP", profile), parts.subarray(18)]
  return { ...file, buffer: riffChunk("RIFF", Buffer.concat([Buffer.from("WEBP"), ...whole])) }
}

/** A WebP that was saved on its side, and says to turn it to the right. */
export const turnedWebp = ({ buffer, ...file }: Upload): Upload => {
  const parts = withWebpHeader(buffer.subarray(12))
  parts.writeUInt8(parts.readUInt8(8) | 8, 8)
  const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1])
  const turn = Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0])
  const exif = riffChunk("EXIF", Buffer.concat([tiff, turn]))
  return { ...file, buffer: riffChunk("RIFF", Buffer.concat([Buffer.from("WEBP"), parts, exif])) }
}

/** Is in the name, model and serial number of the screen below, once for each. */
export const owner = "Zq7Hidden"

/**
 * A small JPG that says more than its picture in the parts that the picture needs: whose screen its
 * colors are for, and something behind its last pixel.
 */
export const telling = async (): Promise<Upload> => {
  const buffer = await readFile(new URL("../../image/fixtures/screen.jpg", import.meta.url))
  return {
    name: "screen.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.concat([buffer.subarray(0, -2), Buffer.from(owner), buffer.subarray(-2)]),
  }
}

/** A photo from a phone that stores extra brightness for HDR screens, as a second picture. */
export const bright = async (): Promise<Upload> => {
  const buffer = await readFile(new URL("../../image/fixtures/plain.jpg", import.meta.url))
  const note = Buffer.from(
    'http://ns.adobe.com/xap/1.0/\0<x hdrgm:Version="1.0" hdrgm:GainMapMax="2"/>',
  )
  const head = Buffer.from([0xff, 0xe1, 0, note.length + 2])
  const second = Buffer.concat([buffer.subarray(0, 2), head, note, buffer.subarray(2)])
  return { name: "bright.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([buffer, second]) }
}

/** A JPG with one wrong byte among its pixels, so that nobody can tell what belongs to them. */
export const damaged = async (): Promise<Upload> => {
  const buffer = await readFile(new URL("../../image/fixtures/restarts.jpg", import.meta.url))
  buffer[buffer.length - 300] = 0xff
  return { name: "damaged.jpg", mimeType: "image/jpeg", buffer }
}

const oddOne = (
  rows: readonly (readonly [what: string, file: Uint8Array, ...rest: unknown[]])[],
  name: string,
) => {
  const found = rows.find(([what]) => what === name)
  if (found === undefined) throw new Error(`There is no ${name}.`)
  return Buffer.from(found[1])
}

/** A PNG with letters for the colors of the pixels that nobody can see. */
export const erased = (): Upload => ({
  name: "erased.png",
  mimeType: "image/png",
  buffer: oddOne(oddHidden, "letters under see-through parts of colors with 8 bits"),
})

/** Two PNGs with a wrong sum, or none, behind their pixels. Browsers show different parts of them. */
export const unsound = (): Upload[] =>
  [
    ["missing.png", "a PNG without a sum behind its packed pixels"],
    ["wrong.png", "a PNG with a wrong sum behind its packed pixels"],
  ].map(([name = "", what = ""]) => ({
    name,
    mimeType: "image/png",
    buffer: oddOne(unclear, what),
  }))

/** A WebP that is partly see-through. */
export const seeThroughWebp = (): Upload => ({
  name: "logo.webp",
  mimeType: "image/webp",
  buffer: Buffer.from(transparent),
})

/** The link under the notice that colors can still be under the see-through parts of a WebP. */
export const expectVeilNotice = async (page: Page) => {
  await expect(page.getByText("Colors can still be under them")).toBeVisible()
  const link = page.getByRole("link", { name: "WebP to PNG (opens in a new tab)" })
  await expect(link).toHaveAttribute("href", "/webp-to-png")
}

/** The same JPG without the last few bytes of its pixels. Browsers still show it. */
export const broken = ({ buffer, ...file }: Upload): Upload => ({
  ...file,
  buffer: Buffer.concat([buffer.subarray(0, -6), buffer.subarray(-2)]),
})

/**
 * A WebP so rough that no setting makes it smaller. Its color profile says that it has more parts than
 * any has, so it can't be cleaned, but browsers show it.
 */
export const rough = async (): Promise<Upload> => {
  const buffer = await readFile(new URL("../../image/fixtures/rough.webp", import.meta.url))
  const parts = withWebpHeader(buffer.subarray(12))
  parts.writeUInt8(parts.readUInt8(8) | 32, 8)
  const profile = Buffer.alloc(132 + 101 * 12)
  profile.writeUInt32BE(101, 128)
  const [header, picture] = [parts.subarray(0, 18), parts.subarray(18)]
  const all = Buffer.concat([Buffer.from("WEBP"), header, riffChunk("ICCP", profile), picture])
  return { name: "rough.webp", mimeType: "image/webp", buffer: riffChunk("RIFF", all) }
}

export const add = (page: Page, ...files: Upload[]) =>
  page.locator('input[type="file"]').setInputFiles(files)

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

/**
 * The same PNG, saying that it was saved on its side and has to be turned to the right. Not every
 * browser does that by itself.
 */
export const turnedPng = ({ buffer, ...file }: Upload): Upload => {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1])
  const turn = Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0])
  const content = Buffer.concat([Buffer.from("eXIf"), tiff, turn])
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(content.length - 4)
  checksum.writeUInt32BE(crc32(content))
  // The first part, about the size and the colors, always ends here.
  const [head, rest] = [buffer.subarray(0, 33), buffer.subarray(33)]
  return { ...file, buffer: Buffer.concat([head, length, content, checksum, rest]) }
}

/** What a link saves: its name and its content. */
export const saved = async (page: Page, link: Locator): Promise<Upload> => {
  const download = page.waitForEvent("download")
  await link.click()
  const file = await download
  const buffer = await readFile(await file.path())
  const mimeType = buffer.subarray(0, 2).toString("hex") === "ffd8" ? "image/jpeg" : ""
  return { name: file.suggestedFilename(), mimeType, buffer }
}

export const download = (page: Page, name = "Download") =>
  saved(page, page.getByRole("link", { name, exact: true }))

type Look = {
  width: number
  height: number
  /** Red, green, blue and opacity at a place given in shares of the width and height. */
  at: (x: number, y: number) => number[]
}

/** Opens an image as the browser shows it. */
export const look = async (page: Page, { buffer }: Upload): Promise<Look> => {
  const { width, height, text } = await page.evaluate(async (file) => {
    const bytes = Uint8Array.from(atob(file), (char) => char.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes]))
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const brush = canvas.getContext("2d")!
    brush.drawImage(bitmap, 0, 0)
    const pixels = brush.getImageData(0, 0, bitmap.width, bitmap.height)
    // Playwright packs a list number by number, which takes seconds for a million of them.
    const reader = new FileReader()
    const loaded = new Promise((resolve) => reader.addEventListener("load", resolve))
    reader.readAsDataURL(new Blob([pixels.data]))
    await loaded
    return { width: bitmap.width, height: bitmap.height, text: String(reader.result) }
  }, buffer.toString("base64"))
  const data = Buffer.from(text.slice(text.indexOf(",") + 1), "base64")
  return {
    width,
    height,
    at: (x, y) => {
      const pixel = Math.floor(y * (height - 1)) * width + Math.floor(x * (width - 1))
      return [...data.subarray(pixel * 4, pixel * 4 + 4)]
    },
  }
}

/** Fails unless the browser shows both images with the very same colors all over. */
export const expectSamePicture = async (page: Page, one: Upload, other: Upload): Promise<void> => {
  const [before, after] = [await look(page, one), await look(page, other)]
  expect([after.width, after.height]).toEqual([before.width, before.height])
  const shares = Array.from({ length: 12 }, (_, index) => index / 11)
  const colorsOf = ({ at }: Look) => shares.flatMap((y) => shares.map((x) => at(x, y)))
  expect(colorsOf(after)).toEqual(colorsOf(before))
}

/** The names of the files in a ZIP, from the list at its end. */
export const namesIn = ({ buffer }: Upload): string[] => {
  const names: string[] = []
  let start = buffer.indexOf("PK\u0001\u0002", 0, "latin1")
  while (start !== -1) {
    const length = buffer.readUInt16LE(start + 28)
    names.push(buffer.subarray(start + 46, start + 46 + length).toString())
    start = buffer.indexOf("PK\u0001\u0002", start + 46 + length, "latin1")
  }
  return names
}

/**
 * Fails if the work sends anything: a request to another origin, whatever it asks for, as its
 * address alone can carry data away, or anything but a GET to the site itself.
 */
export const expectNothingSent = async (page: Page, work: () => Promise<void>): Promise<void> => {
  const sent: string[] = []
  const own = new URL(page.url()).origin
  // The context also sees what a worker asks for.
  page.context().on("request", (request) => {
    const { protocol, origin } = new URL(request.url())
    // A `data:` address holds its content itself, and goes nowhere.
    const elsewhere = protocol !== "data:" && origin !== own
    if (elsewhere || request.method() !== "GET") sent.push(request.url())
  })
  await work()
  expect(sent).toEqual([])
}
