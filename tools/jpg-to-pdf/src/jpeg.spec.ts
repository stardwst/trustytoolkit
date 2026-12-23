import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { isWholeJpeg, readJpeg } from "./jpeg.ts"
import type { Bytes } from "./picture.ts"

const letters = (text: string): number[] => [...text].map((letter) => letter.charCodeAt(0))

const segment = (code: number, content: number[]): number[] => {
  const length = content.length + 2
  return [0xff, code, length >> 8, length & 0xff, ...content]
}

const jfif = segment(0xe0, [...letters("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0])
const adobe = segment(0xee, [...letters("Adobe"), 0, 100, 0, 0, 0, 0, 2])
const frame = (channels = 3, code = 0xc0) =>
  segment(code, [8, 0, 200, 1, 44, channels, ...Array.from({ length: channels * 3 }, () => 0)])
/** Two scans, as a progressive JPEG has, with a restart and an escaped 0xff in the first. */
const pixels = [
  ...segment(0xda, [1, 1, 0, 0, 63, 0]),
  1,
  0xff,
  0x00,
  2,
  0xff,
  0xd0,
  3,
  ...segment(0xda, [1, 1, 0, 0, 63, 0]),
  4,
  5,
]
const end = [0xff, 0xd9]

const exif = (orientation: number, little = true): number[] => {
  const short = (value: number) => (little ? [value, 0] : [0, value])
  const long = (value: number) => (little ? [value, 0, 0, 0] : [0, 0, 0, value])
  const tag = little ? [0x12, 0x01] : [0x01, 0x12]
  return segment(0xe1, [
    ...letters("Exif\0\0"),
    ...letters(little ? "II" : "MM"),
    ...short(42),
    ...long(8),
    ...short(1),
    ...tag,
    ...short(3),
    ...long(1),
    ...short(orientation),
    0,
    0,
  ])
}

const jpeg = (...parts: number[][]): Bytes => new Uint8Array([0xff, 0xd8, ...parts.flat()])

const dataOf = async (bytes: Bytes): Promise<number[]> => [
  ...new Uint8Array((await readJpeg(bytes)?.data.arrayBuffer()) ?? new ArrayBuffer()),
]

describe("readJpeg", () => {
  it("keeps the compressed pixels as they are", async () => {
    const bytes = jpeg(jfif, frame(), pixels, end)
    expect(readJpeg(bytes)).toMatchObject({
      width: 300,
      height: 200,
      orientation: 1,
      color: { space: "rgb" },
      encoding: "jpeg",
    })
    expect(await dataOf(bytes)).toEqual([...bytes])
  })

  context("when a phone was held sideways", () => {
    it("knows how to turn the photo, in either byte order", () => {
      expect(readJpeg(jpeg(exif(6), frame(), pixels, end))?.orientation).toBe(6)
      expect(readJpeg(jpeg(exif(8, false), frame(), pixels, end))?.orientation).toBe(8)
    })

    it("leaves it upright if the note was cut off, as most browsers do", () => {
      const cut = segment(0xe1, exif(6).slice(4, -2))
      expect(readJpeg(jpeg(cut, frame(), pixels, end))?.orientation).toBe(1)
    })

    it("takes a direction that makes no sense for upright", () => {
      expect(readJpeg(jpeg(exif(9), frame(), pixels, end))?.orientation).toBe(1)
      expect(readJpeg(jpeg(exif(6).slice(0, 14), frame(), pixels, end))).toBeUndefined()
      const cut = segment(0xe1, letters("Exif\0\0II"))
      expect(readJpeg(jpeg(cut, frame(), pixels, end))?.orientation).toBe(1)
    })
  })

  context("when the file says more than how the image looks", () => {
    it("leaves out where it was taken, comments and a video after it", async () => {
      const place = segment(0xe1, [...letters("Exif\0\0"), ...letters("52.2297 N")])
      const comment = segment(0xfe, letters("Ann's phone"))
      const video = letters("ftypmp42")
      const bytes = jpeg(jfif, place, comment, adobe, frame(), pixels, end, video)
      expect(await dataOf(bytes)).toEqual([...jpeg(jfif, adobe, frame(), pixels, end)])
    })
  })

  context("when the photo has colors of its own", () => {
    const profile = [...Array.from({ length: 16 }, () => 0), ...letters("RGB ")]
    const body = [...profile, ...Array.from({ length: 200 }, (_, index) => index)]
    const piece = (number: number, count: number, data: number[]) =>
      segment(0xe2, [...letters("ICC_PROFILE\0"), number, count, ...data])

    it("puts the pieces of its color profile together", () => {
      const second = piece(2, 2, body.slice(100))
      const first = piece(1, 2, body.slice(0, 100))
      expect(readJpeg(jpeg(second, first, frame(), pixels, end))?.color).toEqual({
        space: "rgb",
        profile: { data: new Uint8Array(body), deflated: false },
      })
    })

    it("does without a profile that is incomplete or for other images", () => {
      const half = piece(1, 2, body)
      expect(readJpeg(jpeg(half, frame(), pixels, end))?.color).toEqual({ space: "rgb" })
      const whole = piece(1, 1, body)
      expect(readJpeg(jpeg(whole, frame(1), pixels, end))?.color).toEqual({ space: "gray" })
    })
  })

  context("when it is CMYK from a photo program", () => {
    it("says that the colors are stored upside down", () => {
      expect(readJpeg(jpeg(adobe, frame(4), pixels, end))).toMatchObject({
        color: { space: "cmyk" },
        inverted: true,
      })
      expect(readJpeg(jpeg(frame(4), pixels, end))?.inverted).toBe(false)
    })
  })

  context("when a PDF can't hold it", () => {
    it("leaves it to someone else", () => {
      expect(readJpeg(jpeg(frame(3, 0xc3), pixels, end))).toBeUndefined()
      expect(readJpeg(jpeg(jfif, pixels, end))).toBeUndefined()
      expect(readJpeg(jpeg(jfif, frame()))).toBeUndefined()
      expect(readJpeg(new Uint8Array())).toBeUndefined()
    })
  })
})

describe("isWholeJpeg", () => {
  it("looks for the end of the image, whatever comes after it", () => {
    expect(isWholeJpeg(jpeg(jfif, frame(), pixels, end))).toBe(true)
    expect(isWholeJpeg(jpeg(jfif, frame(), pixels, end, letters("a video")))).toBe(true)
  })

  it("notices when a download was cut off, wherever that was", () => {
    const whole = jpeg(jfif, frame(), pixels, end)
    for (let length = 0; length < whole.length; length += 1) {
      expect(isWholeJpeg(whole.subarray(0, length)), `${length}`).toBe(false)
    }
  })
})
