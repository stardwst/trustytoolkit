import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"

import decode, { init as initDecoder } from "@jsquash/jpeg/decode.js"
import { init as initEncoder } from "@jsquash/jpeg/encode.js"
import { context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { isIn, profile as screenProfile, secret } from "../clean/fixtures.ts"
import { plain as cleaned } from "../clean/profile.ts"
import { dress, encodeJpeg } from "./jpeg.ts"
import { flatten } from "./picture.ts"

// Node.js has neither of these. Only the plain parts of ImageData are used.
vi.stubGlobal(
  "ImageData",
  class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height = data.length / 4 / width,
    ) {}
  },
)

/** A canvas that answers with noise, as browsers that hide it do. It can't make a JPG. */
vi.stubGlobal(
  "OffscreenCanvas",
  class {
    getContext() {
      return {
        putImageData: () => {},
        getImageData: (_x: number, _y: number, width: number, height: number) => ({
          data: Uint8ClampedArray.from({ length: width * height * 4 }, () => Math.random() * 256),
        }),
      }
    }
    convertToBlob(): never {
      throw new Error("The canvas can't be trusted.")
    }
  },
)

const wasm = async (path: string) =>
  WebAssembly.compile(await readFile(createRequire(import.meta.url).resolve(path)))

await initEncoder(await wasm("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm"))
await initDecoder(await wasm("@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm"))

/** 16 by 16 pixels of one color. */
const plainly = (color: number[]) => ({
  width: 16,
  height: 16,
  stride: 64,
  pixels: Uint8ClampedArray.from({ length: 1024 }, (_, at) => color[at % 4]!),
})

const text = (value: string): number[] => [...new TextEncoder().encode(value)]

const segment = (marker: number, content: number[]): number[] => [
  0xff,
  marker,
  (content.length + 2) >> 8,
  (content.length + 2) & 0xff,
  ...content,
]

const jfif = segment(0xe0, text("JFIF\0"))
const pixels = [...segment(0xdb, [1, 2, 3]), 0xff, 0xda, 0xff, 0xe1, 9, 0xff, 0xd9]
const plain = Uint8Array.from([0xff, 0xd8, ...jfif, ...pixels])

const bytesOf = async (blob: Blob): Promise<number[]> => [
  ...new Uint8Array(await blob.arrayBuffer()),
]

const profileSegment = (content: number[], index = 1, count = 1): number[] =>
  segment(0xe2, [...text("ICC_PROFILE\0"), index, count, ...content])

describe("finishing a JPG", () => {
  context("when the picture has neither details nor a color profile", () => {
    it("leaves the JPG as it is", async () => {
      expect(await bytesOf(dress(plain, {}))).toEqual([...plain])
    })
  })

  context("when the picture has both", () => {
    it("puts them before the pixels, and changes nothing else", async () => {
      const dressed = dress(plain, {
        profile: Uint8Array.of(7, 8),
        details: Uint8Array.of(5, 6),
      })
      expect(await bytesOf(dressed)).toEqual([
        0xff,
        0xd8,
        ...jfif,
        ...segment(0xe1, [...text("Exif\0\0"), 5, 6]),
        ...profileSegment([7, 8]),
        ...pixels,
      ])
    })
  })

  context("when the browser put in a color profile of its own", () => {
    it("replaces it only with the picture's", async () => {
      const own = Uint8Array.from([0xff, 0xd8, ...jfif, ...profileSegment([1]), ...pixels])
      expect(await bytesOf(dress(own, {}))).toEqual([...own])
      expect(await bytesOf(dress(own, { profile: Uint8Array.of(2) }))).toEqual([
        0xff,
        0xd8,
        ...jfif,
        ...profileSegment([2]),
        ...pixels,
      ])
    })
  })

  context("when a color profile is too long for one segment", () => {
    it("spreads it over several", async () => {
      const profile = Uint8Array.from({ length: 70_000 }, (_, index) => index % 251)
      const room = 65_519
      expect(await bytesOf(dress(plain, { profile }))).toEqual([
        0xff,
        0xd8,
        ...jfif,
        ...profileSegment([...profile.subarray(0, room)], 1, 2),
        ...profileSegment([...profile.subarray(room)], 2, 2),
        ...pixels,
      ])
    })
  })

  context("when the details are longer than a JPG can hold", () => {
    it("leaves them out", async () => {
      expect(await bytesOf(dress(plain, { details: new Uint8Array(65_530) }))).toEqual([...plain])
    })
  })
})

describe("making a JPG", () => {
  context("when the browser hides what is on a canvas", () => {
    it("makes it without one, with the picture's colors", async () => {
      const { output, losses } = await encodeJpeg(plainly([200, 30, 40, 255]))
      const { data } = await decode(await output.blob.arrayBuffer())
      expect(data[0]).toBeCloseTo(200, -1)
      expect(data[1]).toBeCloseTo(30, -1)
      expect(data[2]).toBeCloseTo(40, -1)
      expect(losses).toEqual([])
    })

    it("lays see-through pixels on white", async () => {
      const { output, losses } = await encodeJpeg(plainly([0, 0, 0, 0]))
      const { data } = await decode(await output.blob.arrayBuffer())
      expect([data[0], data[1], data[2]]).toEqual([255, 255, 255])
      expect(losses).toEqual(["transparency"])
    })
  })

  context("when the picture has the color profile of a screen", () => {
    it("keeps the colors, and not whose screen it is", async () => {
      const own = screenProfile()
      const picture = { ...plainly([1, 2, 3, 255]), profile: own, details: Uint8Array.of(1) }
      const { output } = await encodeJpeg(picture)
      for (const blob of [output.blob, output.detailed]) {
        // oxlint-disable-next-line no-await-in-loop
        const bytes = new Uint8Array((await blob?.arrayBuffer()) ?? own)
        expect(isIn(bytes, secret)).toBe(false)
        expect(Buffer.from(bytes).includes(cleaned(own)?.profile ?? own)).toBe(true)
      }
    })
  })

  context("when the color profile can't be read", () => {
    it("says that the colors may look different", async () => {
      const picture = { ...plainly([1, 2, 3, 255]), profile: new Uint8Array(200) }
      const { losses } = await encodeJpeg(picture)
      expect(losses).toEqual(["colors"])
    })
  })

  context("when the details are longer than a JPG can hold", () => {
    it("says that they can't be kept, and offers none", async () => {
      const picture = { ...plainly([1, 2, 3, 255]), details: new Uint8Array(65_528) }
      const { output, losses } = await encodeJpeg(picture)
      expect(output.detailed).toBeUndefined()
      expect(losses).toEqual(["unkept"])
    })
  })
})

describe("flattening", () => {
  it("lays see-through pixels on white and says so", () => {
    const row = Uint8ClampedArray.of(10, 20, 30, 255, 0, 0, 0, 0, 0, 100, 200, 51)
    expect(flatten(row)).toBe(true)
    expect([...row]).toEqual([10, 20, 30, 255, 255, 255, 255, 255, 204, 224, 244, 255])
  })

  it("leaves a solid picture alone", () => {
    const row = Uint8ClampedArray.of(1, 2, 3, 255)
    expect(flatten(row)).toBe(false)
    expect([...row]).toEqual([1, 2, 3, 255])
  })
})
