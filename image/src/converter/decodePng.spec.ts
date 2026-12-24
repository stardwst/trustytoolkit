import { crc32, deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { deflate, png as builtPng } from "../pdf/fixtures.ts"
import { decodePng, isWholeStill } from "./decodePng.ts"

type Part = [name: string, content: Uint8Array]

const partOf = ([name, content]: Part): Buffer => {
  const body = Buffer.concat([Buffer.from(name), content])
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(content.length)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

const png = (...parts: Part[]): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(
    Buffer.concat([
      Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
      ...parts.map(partOf),
      partOf(["IEND", new Uint8Array()]),
    ]),
  )

const header = (width: number, height: number, bits: number, type: number, interlace = 0): Part => {
  const content = Buffer.alloc(13)
  content.writeUInt32BE(width, 0)
  content.writeUInt32BE(height, 4)
  content.set([bits, type, 0, 0, interlace], 8)
  return ["IHDR", content]
}

const data = (...bytes: number[]): Part => ["IDAT", deflateSync(Uint8Array.from(bytes))]

const pixelsOf = async (bytes: Uint8Array<ArrayBuffer>): Promise<number[][]> => {
  const { picture } = await decodePng(bytes)
  return Array.from({ length: picture.width * picture.height }, (_, at) => [
    ...picture.pixels.subarray(at * 4, at * 4 + 4),
  ])
}

describe("reading a PNG", () => {
  context("whatever way its colors are stored", () => {
    it("gives the same pixels as a browser", async () => {
      // One and two bits of gray, where the second color of the first is see-through.
      const clear: Part = ["tRNS", Uint8Array.of(0, 1)]
      expect(await pixelsOf(png(header(3, 1, 1, 0), clear, data(0, 0b01000000)))).toEqual([
        [0, 0, 0, 255],
        [255, 255, 255, 0],
        [0, 0, 0, 255],
      ])
      expect(await pixelsOf(png(header(2, 1, 2, 0), data(0, 0b01100000)))).toEqual([
        [85, 85, 85, 255],
        [170, 170, 170, 255],
      ])
      // A list of colors, with an opacity for the first only.
      const list: Part = ["PLTE", Uint8Array.of(1, 2, 3, 4, 5, 6)]
      const opacity: Part = ["tRNS", Uint8Array.of(9)]
      expect(await pixelsOf(png(header(2, 1, 4, 3), list, opacity, data(0, 0x01)))).toEqual([
        [1, 2, 3, 9],
        [4, 5, 6, 255],
      ])
      // Gray with opacity, and 16 bits for each color, of which one is see-through.
      expect(await pixelsOf(png(header(1, 1, 8, 4), data(0, 7, 8)))).toEqual([[7, 7, 7, 8]])
      const hole: Part = ["tRNS", Uint8Array.of(1, 2, 3, 4, 5, 6)]
      const deep = data(0, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 7)
      expect(await pixelsOf(png(header(2, 1, 16, 2), hole, deep))).toEqual([
        [1, 3, 5, 0],
        [1, 3, 5, 255],
      ])
      // The closest of the 8-bit numbers, which isn't always the upper half.
      expect(await pixelsOf(png(header(1, 1, 16, 0), data(0, 0, 200)))).toEqual([[1, 1, 1, 255]])
    })

    it("gives the ones of a screen where they are stored with another brightness", async () => {
      // 1.0: as much light as the numbers say. Opacity has nothing to do with it.
      const curve: Part = ["gAMA", Uint8Array.of(0, 1, 0x86, 0xa0)]
      const half = png(header(1, 1, 8, 6), curve, data(0, 0, 128, 255, 128))
      expect(await pixelsOf(half)).toEqual([[0, 186, 255, 128]])
      const list: Part = ["PLTE", Uint8Array.of(0, 128, 255)]
      const listed = png(header(1, 1, 8, 3), curve, list, data(0, 0))
      expect(await pixelsOf(listed)).toEqual([[0, 186, 255, 255]])
      // With 16 bits, dark shades that 8 bits can't tell apart become different ones.
      const dark = png(header(2, 1, 16, 0), curve, data(0, 0, 20, 0, 120))
      const [first, second] = await pixelsOf(dark)
      expect([first?.[0], second?.[0]]).toEqual([6, 15])
      const bits = png(header(2, 1, 2, 0), curve, data(0, 0b01100000))
      expect(await pixelsOf(bits)).toEqual([
        [155, 155, 155, 255],
        [212, 212, 212, 255],
      ])
    })
  })

  context("when its rows are stored as differences", () => {
    it("adds them up again", async () => {
      // One row for each kind: to the left, above, their average, and the closest neighbor.
      const rows = [
        [1, 10, 20, 30, 5, 5, 5],
        [2, 1, 1, 1, 1, 1, 1],
        [3, 5, 5, 5, 0, 0, 0],
        [4, 1, 1, 1, 1, 1, 1],
      ]
      const bytes = png(header(2, 4, 8, 2), data(...rows.flat()))
      expect((await pixelsOf(bytes)).map((pixel) => pixel.slice(0, 3))).toEqual([
        [10, 20, 30],
        [15, 25, 35],
        [11, 21, 31],
        [16, 26, 36],
        [10, 15, 20],
        [13, 20, 28],
        [11, 16, 21],
        [14, 21, 29],
      ])
    })
  })

  context("when it is interlaced", () => {
    it("puts each pixel in its place", async () => {
      const [width, height] = [5, 5]
      const rounds = [
        [0, 0, 8, 8],
        [4, 0, 8, 8],
        [0, 4, 4, 8],
        [2, 0, 4, 4],
        [0, 2, 2, 4],
        [1, 0, 2, 2],
        [0, 1, 1, 2],
      ] as const
      const stored: number[] = []
      for (const [left, top, across, down] of rounds) {
        if (left >= width) continue
        for (let y = top; y < height; y += down) {
          stored.push(0)
          for (let x = left; x < width; x += across) stored.push(y * width + x)
        }
      }
      const pixels = await pixelsOf(png(header(width, height, 8, 0, 1), data(...stored)))
      expect(pixels.map(([gray]) => gray)).toEqual(Array.from({ length: 25 }, (_, at) => at))
    })
  })

  context("when its data comes in a great many parts", () => {
    it("reads it all the same", async () => {
      const [name, content] = data(0, 1, 2, 3)
      const [first, rest] = [content.subarray(0, 4), content.subarray(4)]
      const whole = png(header(1, 1, 8, 2), [name, first], [name, rest])
      // Behind the first of the two: 8 bytes in front of all, 25 for the header, and 16 for itself.
      const part = partOf([name, Buffer.alloc(0)])
      const empty = Buffer.alloc(200_000 * part.length, part)
      const bytes = Buffer.concat([whole.subarray(0, 49), empty, whole.subarray(49)])
      expect(await pixelsOf(new Uint8Array(bytes))).toEqual([[1, 2, 3, 255]])
    })
  })

  context("when it has more than pixels", () => {
    const row = data(0, 1, 2, 3, 4, 5, 6)

    it("turns it upright, and says that there are notes", async () => {
      const exif = Buffer.from("4d4d002a00000008000101120003000000010006000000000000", "hex")
      const bytes = png(header(2, 1, 8, 2), ["eXIf", exif], row)
      const { picture, losses } = await decodePng(bytes)
      expect(picture).toMatchObject({ width: 1, height: 2, stride: 4 })
      expect(losses).toEqual(["details"])
    })

    it("keeps a color profile, and says so if it is for something else", async () => {
      const profile = (space: string) => {
        const content = Buffer.alloc(200)
        content.write(space, 16)
        return content
      }
      const withProfile = (space: string) => {
        const content = Buffer.concat([Buffer.from("name\0\0"), deflateSync(profile(space))])
        return png(header(2, 1, 8, 2), ["iCCP", content], row)
      }
      const kept = await decodePng(withProfile("RGB "))
      expect(kept.losses).toEqual([])
      expect(Buffer.from(kept.picture.profile ?? []).equals(profile("RGB "))).toBe(true)
      const other = await decodePng(withProfile("GRAY"))
      expect(other.losses).toEqual(["colors"])
      expect(other.picture.profile).toBeUndefined()
    })
  })

  context("when it can't be read", () => {
    const refused = (bytes: Uint8Array<ArrayBuffer>, problem: string) =>
      expect(decodePng(bytes)).rejects.toMatchObject({ problem })

    it("says why", async () => {
      const whole = png(header(2, 1, 8, 2), data(0, 1, 2, 3, 4, 5, 6))
      await refused(new TextEncoder().encode("not an image"), "format")
      await refused(whole.slice(0, 50), "damaged")
      // Fewer pixels than the header says, none at all, and one that isn't in the list of colors.
      await refused(png(header(2, 9, 8, 2), data(0, 1, 2, 3, 4, 5, 6)), "damaged")
      await refused(png(header(2, 1, 8, 2)), "damaged")
      const list: Part = ["PLTE", Uint8Array.of(1, 2, 3)]
      await refused(png(header(1, 1, 8, 3), list, data(0, 1)), "damaged")
      await refused(png(header(2, 1, 8, 3), data(0, 0, 0)), "damaged")
      await refused(png(header(2, 1, 5, 2), data(0, 0, 0)), "damaged")
      await refused(png(header(1, 1, 8, 0), ["acTL", new Uint8Array(8)], data(0, 0)), "animated")
      // A part that a decoder has to know, and this one doesn't.
      await refused(png(header(1, 1, 8, 0), ["CgBI", new Uint8Array(4)], data(0, 0)), "damaged")
    })

    it("refuses one that changed since it was written, wherever that is seen", async () => {
      const clear: Part = ["tRNS", Uint8Array.of(0, 1, 0, 2, 0, 3)]
      const whole = png(header(2, 1, 8, 2), clear, data(0, 1, 2, 3, 4, 5, 6))
      const places = Array.from({ length: whole.length - 8 }, (_, at) => at + 8)
      const outcomes = await Promise.all(
        places.map((at) => {
          const changed = whole.slice()
          changed[at] = (changed[at] ?? 0) ^ 1
          return decodePng(changed).then(
            () => `read with byte ${at} changed`,
            (error: { problem?: string }) => error.problem,
          )
        }),
      )
      expect(new Set(outcomes)).toEqual(new Set(["damaged"]))
    })
  })

  context("when it would take more memory than there is", () => {
    it("says so before taking any", async () => {
      await expect(decodePng(png(header(60_000, 60_000, 8, 6), data(0)))).rejects.toMatchObject({
        problem: "size",
      })
      // Small enough, but with far too little data to be true.
      await expect(decodePng(png(header(9999, 9999, 8, 6), data(0)))).rejects.toMatchObject({
        problem: "damaged",
      })
    })

    it("stops at the last pixel, however much more is packed into it", async () => {
      const bomb: Part = ["IDAT", deflateSync(new Uint8Array(200_000_000))]
      const { picture } = await decodePng(png(header(1, 1, 8, 0), bomb))
      expect([...picture.pixels]).toEqual([0, 0, 0, 255])
    })
  })
})

describe("isWholeStill", () => {
  const rows = [0, 1, 2, 3, 4, 5, 6, 0, 7, 8, 9, 10, 11, 12]
  const size = { width: 2, height: 2 }
  /** Changes one byte, counted from the end, and leaves the checksum that a PNG has around it. */
  const spoiled = (bytes: Uint8Array<ArrayBuffer>, fromEnd: number) => {
    const result = bytes.slice()
    result[result.length - fromEnd]! ^= 255
    return result
  }
  const ending = 12

  it("is true if only one of the two checksums is wrong", async () => {
    const packed = await deflate(rows)
    const inner = builtPng(size, [], spoiled(packed, 1))
    const outer = spoiled(builtPng(size, [], packed), ending + 1)
    for (const bytes of [inner, outer]) {
      // oxlint-disable-next-line no-await-in-loop
      await expect(decodePng(bytes)).rejects.toMatchObject({ problem: "damaged" })
      // oxlint-disable-next-line no-await-in-loop
      expect(await isWholeStill(bytes)).toBe(true)
    }
  })

  it("doesn't mind how the pixels are split into parts", async () => {
    const packed = spoiled(await deflate(rows), 1)
    const single = Array.from(packed, (byte) => [byte])
    expect(await isWholeStill(builtPng(size, [], ...single))).toBe(true)
    const [head, tail] = [packed.subarray(0, 1), packed.subarray(-3)]
    expect(await isWholeStill(builtPng(size, [], head, packed.subarray(1, -3), tail))).toBe(true)
  })

  it("is true if there is more than the picture", async () => {
    expect(await isWholeStill(builtPng(size, [], await deflate([...rows, 0, 9, 9])))).toBe(true)
  })

  it("is false if both are wrong, a row is missing, or it is no PNG", async () => {
    const packed = await deflate(rows)
    const both = spoiled(builtPng(size, [], spoiled(packed, 1)), ending + 1)
    expect(await isWholeStill(both)).toBe(false)
    expect(await isWholeStill(builtPng(size, [], await deflate(rows.slice(0, 7))))).toBe(false)
    expect(await isWholeStill(Uint8Array.of(1, 2, 3))).toBe(false)
  })
})
