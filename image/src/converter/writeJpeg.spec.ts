import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import sharp from "sharp"

import { isIn, profile as profileOfScreen, secret } from "../clean/fixtures.ts"
import { plain } from "../clean/profile.ts"
import { screenProfile, srgbPrimaries } from "../color.ts"
import { codesFor, createJpeg, createWriter } from "./writeJpeg.ts"

type Size = { width: number; height: number }
type Paint = (x: number, y: number) => [red: number, green: number, blue: number]

const drawn = ({ width, height }: Size, paint: Paint): Uint8ClampedArray<ArrayBuffer> => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let at = 0; at < width * height; at += 1) {
    pixels.set([...paint(at % width, Math.floor(at / width)), 255], at * 4)
  }
  return pixels
}

const written = (size: Size, pixels: Uint8ClampedArray, rows = size.height) => {
  const writer = createWriter(size)
  const step = rows * size.width * 4
  for (let at = 0; at < pixels.length; at += step) {
    writer.add(pixels.slice(at, at + step), at / size.width / 4)
  }
  return writer.finish()
}

/** What libjpeg makes of a file, which shares no code with the writer. It fails on any warning. */
const opened = async (jpeg: Uint8Array) => {
  const image = sharp(jpeg, { failOn: "warning" })
  const { width, height, chromaSubsampling, isProgressive } = await image.metadata()
  const pixels = await image.ensureAlpha().raw().toBuffer()
  return { size: { width, height }, chromaSubsampling, isProgressive, pixels }
}

const differences = (one: ArrayLike<number>, other: ArrayLike<number>) => {
  const all = Array.from(one, (value, at) => Math.abs(value - (other[at] ?? Number.NaN)))
  return {
    average: all.reduce((sum, value) => sum + value, 0) / all.length,
    most: all.reduce((most, value) => Math.max(most, value), 0),
  }
}

/** A made-up number for each place, the same in every run. */
const noise = (x: number, y: number, channel: number): number =>
  (Math.imul(x * 73_856_093 + y * 19_349_663 + channel * 83_492_791 + 7, 0x9e37_79b1) >>> 13) & 255

const paints: Record<string, Paint> = {
  "a soft blend": (x, y) => [x * 2 + 20, y * 2 + 40, 200 - x - y],
  "shades of gray": (x, y) => [(x + y) * 2, (x + y) * 2, (x + y) * 2],
  "red lines on blue": (x, y) => ((x >> 1) % 3 === 0 || y % 5 === 0 ? [255, 0, 0] : [0, 0, 255]),
  "black and white pixels": (x, y) => ((x + y) % 2 === 0 ? [0, 0, 0] : [255, 255, 255]),
  noise: (x, y) => [noise(x, y, 0), noise(x, y, 1), noise(x, y, 2)],
}

const wide = 65_500

describe("writing a JPG", () => {
  it.each(Object.entries(paints))(
    "is as close to %s as libjpeg at its quality",
    async (_, paint) => {
      const size = { width: 90, height: 60 }
      const pixels = drawn(size, paint)
      const { pixels: ours } = await opened(written(size, pixels))
      const theirs = await sharp(pixels, { raw: { ...size, channels: 4 } })
        .removeAlpha()
        .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
        .toBuffer()
      const best = differences(pixels, (await opened(theirs)).pixels)
      const { average, most } = differences(pixels, ours)
      expect(average).toBeLessThan(best.average * 1.02 + 0.1)
      expect(most).toBeLessThan(best.most * 1.2 + 5)
    },
  )

  it.each([
    [1, 1],
    [7, 5],
    [8, 8],
    [9, 17],
    [300, 1],
    [1, 300],
    [wide, 1],
    [1, wide],
  ])("opens without a warning at %i × %i pixels", async (width, height) => {
    const size = { width, height }
    const pixels = drawn(size, (x, y) => [((x + y) >> 3) & 255, 90, 160])
    const read = await opened(written(size, pixels))
    expect(read).toMatchObject({ size, chromaSubsampling: "4:4:4", isProgressive: false })
    expect(differences(pixels, read.pixels).most).toBeLessThan(8)
  })

  it("makes the same file however many rows come at a time", () => {
    const size = { width: 21, height: 50 }
    const pixels = drawn(size, paints.noise!)
    const whole = written(size, pixels)
    for (const rows of [1, 3, 8, 13, 16, 49]) expect(written(size, pixels, rows)).toEqual(whole)
  })

  it("keeps shades of gray free of color", async () => {
    const size = { width: 64, height: 64 }
    const { pixels } = await opened(written(size, drawn(size, paints["shades of gray"]!)))
    for (let at = 0; at < pixels.length; at += 4) {
      expect(pixels[at + 1]).toBe(pixels[at])
      expect(pixels[at + 2]).toBe(pixels[at])
    }
  })

  it("holds more than fits into one piece of memory", async () => {
    const size = { width: 1200, height: 1400 }
    const pixels = drawn(size, paints.noise!)
    const jpeg = written(size, pixels, 256)
    expect(jpeg.length).toBeGreaterThan(2_000_000)
    expect(differences(pixels, (await opened(jpeg)).pixels).average).toBeLessThan(5)
  })
})

describe("the codes for symbols", () => {
  /** Each length has as many codes as its symbols say, and none starts like another. */
  const expectSound = (counts: Uint32Array) => {
    const { stated, codes } = codesFor(counts)
    const used = [...counts.keys()].filter((symbol) => counts[symbol]! > 0)
    const texts = used.map((symbol) =>
      (codes[symbol]! >> 5).toString(2).padStart(codes[symbol]! & 31, "0"),
    )
    expect(stated.slice(16).toSorted((a, b) => a - b)).toEqual(used)
    expect(stated.slice(0, 16)).toEqual(
      Array.from({ length: 16 }, (_, at) => texts.filter((text) => text.length === at + 1).length),
    )
    for (const text of texts) {
      expect(text.length).toBeLessThanOrEqual(16)
      expect(text).toContain("0")
      expect(texts.filter((other) => other.startsWith(text))).toEqual([text])
    }
    return texts
  }

  it("are short for common ones", () => {
    const texts = expectSound(Uint32Array.of(1, 90, 5, 0, 20))
    expect(texts.map((text) => text.length)).toEqual([4, 1, 3, 2])
  })

  it("work for a single one", () => {
    expect(expectSound(Uint32Array.of(0, 0, 8))).toEqual(["0"])
  })

  it("are never longer than a JPG allows", () => {
    const counts = new Uint32Array(256)
    let [one, next] = [1, 1]
    for (let symbol = 0; symbol < 40; symbol += 1) {
      counts[symbol] = one
      ;[one, next] = [next, one + next]
    }
    expectSound(counts)
    expectSound(new Uint32Array(256).fill(3))
  })
})

describe("areas of one color", () => {
  it("come out as libjpeg would have them", async () => {
    // Eight by eight colors, each a block of its own. The first is yellow, whose blue is half a step.
    const size = { width: 64, height: 64 }
    const colors = Array.from({ length: 64 }, (_, at): [number, number, number] =>
      at === 0 ? [255, 255, 0] : [(at * 73) % 256, (at * 151) % 256, (at * 199) % 256],
    )
    const pixels = drawn(size, (x, y) => colors[(y >> 3) * 8 + (x >> 3)]!)
    const theirs = await sharp(pixels, { raw: { ...size, channels: 4 } })
      .removeAlpha()
      .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
      .toBuffer()
    const [ours, expected] = [await opened(written(size, pixels)), await opened(theirs)]
    expect(Buffer.compare(ours.pixels, expected.pixels)).toBe(0)
  })
})

describe("making a JPG of strips", () => {
  const size = { width: 16, height: 16 }

  it("lays see-through pixels on white and says so", async () => {
    const jpeg = createJpeg(size)
    jpeg.add(new Uint8ClampedArray(16 * 16 * 4), 0)
    const { output, losses } = jpeg.finish({})
    const { pixels } = await opened(new Uint8Array(await output.blob.arrayBuffer()))
    expect(new Set(pixels)).toEqual(new Set([255]))
    expect(losses).toEqual(["transparency"])
  })

  it("keeps a color profile that takes several parts", async () => {
    // Its curve is a list of 65,000 numbers, as programs that measure a screen write them.
    const curve = Buffer.alloc(12 + 65_000 * 2)
    curve.write("curv")
    curve.writeUInt32BE(65_000, 8)
    for (let at = 0; at < 65_000; at += 1) curve.writeUInt16BE(at, 12 + at * 2)
    const profile = screenProfile(srgbPrimaries, Uint8Array.from(curve))
    const kept = plain(profile)?.profile ?? profile
    expect(kept.length).toBeGreaterThan(130_000)
    const jpeg = createJpeg(size)
    jpeg.add(drawn(size, paints["a soft blend"]!), 0)
    const { output, losses } = jpeg.finish({ profile })
    const { icc } = await sharp(await output.blob.arrayBuffer(), { failOn: "warning" }).metadata()
    expect(icc && Buffer.compare(icc, kept)).toBe(0)
    expect(losses).toEqual([])
  })

  it("keeps the colors of a screen, and not whose screen it is", async () => {
    const own = profileOfScreen()
    const jpeg = createJpeg(size)
    jpeg.add(drawn(size, paints["a soft blend"]!), 0)
    const { output, losses } = jpeg.finish({ profile: own })
    const bytes = new Uint8Array(await output.blob.arrayBuffer())
    expect(isIn(bytes, secret)).toBe(false)
    expect(Buffer.from(bytes).includes(plain(own)?.profile ?? own)).toBe(true)
    expect(losses).toEqual([])
  })

  context("when the color profile can't be read", () => {
    it("says that the colors may look different", async () => {
      const jpeg = createJpeg(size)
      jpeg.add(drawn(size, paints["a soft blend"]!), 0)
      const { output, losses } = jpeg.finish({ profile: Uint8Array.of(1, 2, 3) })
      expect((await sharp(await output.blob.arrayBuffer()).metadata()).icc).toBeUndefined()
      expect(losses).toEqual(["colors"])
    })
  })

  context("when a side is longer than programs open", () => {
    it("is refused at once", () => {
      expect(() => createJpeg({ width: wide + 1, height: 1 })).toThrowError("size")
      expect(() => createJpeg({ width: 1, height: 99_999_999 })).toThrowError("size")
    })
  })
})
