import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Bytes } from "./picture.ts"
import { isWholePng, readPng } from "./png.ts"

const letters = (text: string): number[] => [...text].map((letter) => letter.charCodeAt(0))

/** The checksum at the end stays empty, as nothing here looks at it. */
const chunk = (type: string, data: Iterable<number>): number[] => {
  const content = [...data]
  return [
    0,
    0,
    content.length >> 8,
    content.length & 0xff,
    ...letters(type),
    ...content,
    0,
    0,
    0,
    0,
  ]
}

const header = (type: number, { bits = 8, interlaced = 0 } = {}) =>
  chunk("IHDR", [0, 0, 1, 44, 0, 0, 0, 200, bits, type, 0, 0, interlaced])

const iend = [0, 0, 0, 0, ...letters("IEND"), 0xae, 0x42, 0x60, 0x82]

const png = (...chunks: number[][]): Bytes =>
  new Uint8Array([0x89, ...letters("PNG\r\n\x1a\n"), ...chunks.flat(), ...iend])

const deflate = async (bytes: number[]): Promise<number[]> => {
  const stream = new Blob([new Uint8Array(bytes)]).stream()
  const deflated = new Response(stream.pipeThrough(new CompressionStream("deflate")))
  return [...new Uint8Array(await deflated.arrayBuffer())]
}

describe("readPng", () => {
  it("joins the compressed pixels without touching them", async () => {
    const picture = await readPng(png(header(2), chunk("IDAT", [1, 2]), chunk("IDAT", [3])))
    expect(picture).toMatchObject({
      width: 300,
      height: 200,
      bits: 8,
      color: { space: "rgb" },
      encoding: "rows",
    })
    expect([...new Uint8Array((await picture?.data.arrayBuffer()) ?? [])]).toEqual([1, 2, 3])
  })

  it("takes gray and a palette, however few bits they use", async () => {
    const gray = await readPng(png(header(0, { bits: 16 }), chunk("IDAT", [1])))
    expect(gray).toMatchObject({ bits: 16, color: { space: "gray" } })
    const palette = [255, 0, 0, 0, 0, 255]
    const indexed = png(header(3, { bits: 1 }), chunk("PLTE", palette), chunk("IDAT", [1]))
    expect(await readPng(indexed)).toMatchObject({
      bits: 1,
      color: { space: "palette", palette: new Uint8Array(palette) },
    })
  })

  context("when it says which way up it is", () => {
    // A TIFF file with one entry: orientation 6, a quarter turn.
    const exif = [
      73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
    ]

    it("keeps that with the pixels", async () => {
      const turned = png(header(2), chunk("eXIf", exif), chunk("IDAT", [1]))
      expect((await readPng(turned))?.orientation).toBe(6)
      const plain = png(header(2), chunk("IDAT", [1]))
      expect((await readPng(plain))?.orientation).toBe(1)
    })

    it("reads it where a program wrote it as in a JPG", async () => {
      const named = png(
        header(2),
        chunk("eXIf", [...letters("Exif\0\0"), ...exif]),
        chunk("IDAT", [1]),
      )
      expect((await readPng(named))?.orientation).toBe(6)
    })

    it("takes one that is cut off for upright", async () => {
      const cut = png(header(2), chunk("eXIf", exif.slice(0, 9)), chunk("IDAT", [1]))
      expect((await readPng(cut))?.orientation).toBe(1)
    })
  })

  context("when it has a color profile", () => {
    const profile = (space: string) => [
      ...Array.from({ length: 16 }, () => 0),
      ...letters(space),
      ...Array.from({ length: 200 }, () => 7),
    ]
    const withProfile = (data: number[]) =>
      png(header(2), chunk("iCCP", [...letters("P3\0"), 0, ...data]), chunk("IDAT", [1]))

    it("passes it on, still deflated", async () => {
      const deflated = await deflate(profile("RGB "))
      expect((await readPng(withProfile(deflated)))?.color).toEqual({
        space: "rgb",
        profile: { data: new Uint8Array(deflated), deflated: true },
      })
    })

    it("does without one that is broken or for other images", async () => {
      const wrong = withProfile(await deflate(profile("GRAY")))
      expect((await readPng(wrong))?.color).toEqual({ space: "rgb" })
      expect((await readPng(withProfile([1, 2, 3])))?.color).toEqual({ space: "rgb" })
    })
  })

  context("when a PDF would need it in another form", () => {
    it("leaves it to someone else", async () => {
      const data = chunk("IDAT", [1])
      expect(await readPng(png(header(6), data))).toBeUndefined()
      expect(await readPng(png(header(2, { interlaced: 1 }), data))).toBeUndefined()
      expect(await readPng(png(header(2), chunk("tRNS", [0, 0]), data))).toBeUndefined()
      expect(await readPng(png(header(3), data))).toBeUndefined()
      expect(await readPng(png(header(2)))).toBeUndefined()
      expect(await readPng(png())).toBeUndefined()
    })
  })
})

describe("isWholePng", () => {
  const whole = png(header(2), chunk("IDAT", [1, 2, 3]))

  it("looks for the end of the image", () => {
    expect(isWholePng(whole)).toBe(true)
    expect(isWholePng(new Uint8Array([...whole, 1, 2, 3]))).toBe(true)
  })

  it("notices when a download was cut off, wherever that was", () => {
    for (let length = 0; length < whole.length; length += 1) {
      expect(isWholePng(whole.subarray(0, length)), `${length}`).toBe(false)
    }
  })
})
