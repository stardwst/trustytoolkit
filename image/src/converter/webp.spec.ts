import { readFile } from "node:fs/promises"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { vi } from "vitest"

import { decodeWebp } from "./webp.ts"

// The decoder answers with the browser's ImageData, which Node.js doesn't have.
vi.stubGlobal(
  "ImageData",
  class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number,
    ) {}
  },
)

// The real decoder. Only the address that the build gives its WebAssembly is swapped for it.
vi.mock("@jsquash/webp/codec/dec/webp_dec.wasm?url", async () => {
  const { readFileSync: read } = await import("node:fs")
  const { createRequire: from } = await import("node:module")
  const bytes = read(from(import.meta.url).resolve("@jsquash/webp/codec/dec/webp_dec.wasm"))
  return { default: `data:application/wasm;base64,${bytes.toString("base64")}` }
})

const sample = new Uint8Array(
  await readFile(new URL("../../fixtures/transparent.webp", import.meta.url)),
)

const chunk = (name: string, content: Uint8Array): number[] => [
  ...new TextEncoder().encode(name),
  ...new Uint8Array(Uint32Array.of(content.length).buffer),
  ...content,
  ...(content.length % 2 === 1 ? [0] : []),
]

/** The sample with more parts, as WebP's extended kind has them. */
const extended = (...chunks: number[][]): Uint8Array<ArrayBuffer> => {
  // Color profile, alpha and Exif, then the width and height, less one.
  const head = chunk("VP8X", Uint8Array.of(0x38, 0, 0, 0, 63, 0, 0, 47, 0, 0))
  const body = [...head, ...chunks.flat(), ...sample.subarray(12)]
  return Uint8Array.from([
    ...new TextEncoder().encode("RIFF"),
    ...new Uint8Array(Uint32Array.of(body.length + 4).buffer),
    ...new TextEncoder().encode("WEBP"),
    ...body,
  ])
}

const profile = (space: string): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(131)
  bytes.set(new TextEncoder().encode(space), 16)
  return bytes
}

describe("decoding a WebP", () => {
  it("gives the very pixels it holds, see-through ones too", async () => {
    const { picture, losses } = await decodeWebp(sample)
    const { width, height, pixels } = picture
    expect([width, height]).toEqual([64, 48])
    const expected = Array.from({ length: width * height }, (_, index) => {
      const x = index % width
      const y = Math.floor(index / width)
      const solid = x < 40 ? (7 * x + y) & 255 : 255
      return [4 * x, 5 * y, (x * y) & 255, x < 16 ? 0 : solid]
    }).flat()
    expect([...pixels]).toEqual(expected)
    expect(losses).toEqual([])
  })

  it("keeps a color profile, unless it is for something other than a screen", async () => {
    const own = await decodeWebp(extended(chunk("ICCP", profile("RGB "))))
    expect(own.picture.profile).toEqual(profile("RGB "))
    const print = await decodeWebp(extended(chunk("ICCP", profile("CMYK"))))
    expect(print.picture.profile).toBeUndefined()
  })

  context("when it has hidden details", () => {
    it("says that they get lost", async () => {
      const { losses } = await decodeWebp(extended(chunk("EXIF", Uint8Array.of(1, 2))))
      expect(losses).toEqual(["details"])
    })
  })

  context("when it is animated", () => {
    it("turns it away rather than give one of its pictures", async () => {
      const animated = extended(chunk("ANIM", new Uint8Array(6)))
      await expect(decodeWebp(animated)).rejects.toMatchObject({ problem: "animated" })
    })
  })

  context("when it is damaged or something else", () => {
    it("says which", async () => {
      await expect(decodeWebp(sample.slice(0, 60))).rejects.toMatchObject({ problem: "damaged" })
      await expect(decodeWebp(new Uint8Array(60))).rejects.toMatchObject({ problem: "format" })
      await expect(decodeWebp(new Uint8Array())).rejects.toMatchObject({ problem: "format" })
    })
  })
})
