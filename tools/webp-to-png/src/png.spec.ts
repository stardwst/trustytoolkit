import { crc32, inflateSync } from "node:zlib"

import { isIn, profile as screenProfile, secret } from "@trustytoolkit/image/clean/fixtures"
import { plain } from "@trustytoolkit/image/clean/profile"
import type { Picture } from "@trustytoolkit/image/converter/picture"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { encodePng, isPng } from "./png.ts"

type Chunk = { name: string; content: Buffer }

/** Reads a PNG's parts, and checks the sum at the end of each. */
const chunksOf = (png: Buffer): Chunk[] => {
  const chunks: Chunk[] = []
  let at = 8
  while (at < png.length) {
    const end = at + 8 + png.readUInt32BE(at)
    expect(png.readUInt32BE(end)).toBe(crc32(png.subarray(at + 4, end)))
    chunks.push({
      name: png.toString("latin1", at + 4, at + 8),
      content: png.subarray(at + 8, end),
    })
    at = end + 4
  }
  return chunks
}

/** Undoes the filters as the PNG specification describes them. */
const pixelsOf = (data: Buffer, width: number, size: number): number[][] => {
  const length = width * size
  const rows: number[][] = []
  for (let start = 0; start < data.length; start += length + 1) {
    const above = rows.at(-1) ?? Array.from({ length }, () => 0)
    const row: number[] = []
    for (let at = 0; at < length; at += 1) {
      const a = row[at - size] ?? 0
      const b = above[at] ?? 0
      const c = above[at - size] ?? 0
      const p = a + b - c
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)]
      const nearest = pb <= pc ? b : c
      const paeth = pa <= pb && pa <= pc ? a : nearest
      const guess = [0, a, b, Math.floor((a + b) / 2), paeth][data[start] ?? 0] ?? 0
      row.push(((data[start + 1 + at] ?? 0) + guess) % 256)
    }
    rows.push(row)
  }
  return rows
}

const read = async (blob: Blob) => {
  const png = Buffer.from(await blob.arrayBuffer())
  expect(isPng(png)).toBe(true)
  const chunks = chunksOf(png)
  const header = chunks[0]?.content ?? Buffer.alloc(13)
  const width = header.readUInt32BE(0)
  const size = header[9] === 6 ? 4 : 3
  const data = chunks.filter(({ name }) => name === "IDAT").map(({ content }) => content)
  return {
    names: [...new Set(chunks.map(({ name }) => name))],
    width,
    height: header.readUInt32BE(4),
    size,
    rows: pixelsOf(inflateSync(Buffer.concat(data)), width, size),
    profile: chunks.find(({ name }) => name === "iCCP")?.content,
  }
}

/** A picture with smooth parts and noise, taller than what is compressed at a time. */
const picture = (alpha: (at: number) => number, padding = 0): Picture => {
  const [width, height] = [37, 150]
  const stride = width * 4 + padding
  const pixels = new Uint8Array(stride * height).fill(99)
  for (let index = 0; index < width * height; index += 1) {
    const [x, y] = [index % width, Math.floor(index / width)]
    const noise = (index * 7919) % 256
    pixels.set([x * 6, y > 75 ? noise : y, (x * y) % 256, alpha(index)], y * stride + x * 4)
  }
  return { width, height, pixels, stride }
}

const expected = ({ width, height, pixels, stride }: Picture, size: number): number[][] =>
  Array.from({ length: height }, (_, row) =>
    [...pixels.subarray(row * stride, row * stride + width * 4)].filter(
      (_value, at) => at % 4 < size,
    ),
  )

describe("writing a PNG", () => {
  context("when the picture is partly see-through", () => {
    it("keeps every pixel exactly, but no color that is hidden under a see-through one", async () => {
      const source = picture((at) => at % 256)
      const png = await read((await encodePng(source)).output.blob)
      expect(png).toMatchObject({ width: 37, height: 150, size: 4 })
      expect(png.names).toEqual(["IHDR", "IDAT", "IEND"])
      const shown = expected(source, 4).map((row) =>
        row.map((value, at) => (row[at - (at % 4) + 3] === 0 ? 0 : value)),
      )
      expect(shown).not.toEqual(expected(source, 4))
      expect(png.rows).toEqual(shown)
    })
  })

  context("when the picture is solid", () => {
    it("leaves transparency out, and keeps every pixel", async () => {
      const source = picture(() => 255, 12)
      const png = await read((await encodePng(source)).output.blob)
      expect(png.size).toBe(3)
      expect(png.rows).toEqual(expected(source, 3))
    })
  })

  context("when the picture has a color profile", () => {
    it("keeps its colors, before the pixels, and not whose screen they are for", async () => {
      const profile = screenProfile()
      const { output, losses } = await encodePng({ ...picture(() => 255), profile })
      const png = await read(output.blob)
      expect(losses).toEqual([])
      expect(png.names).toEqual(["IHDR", "iCCP", "IDAT", "IEND"])
      expect(png.profile?.toString("latin1", 0, 13)).toBe("ICC profile\0\0")
      const kept = new Uint8Array(inflateSync(png.profile?.subarray(13) ?? ""))
      expect(isIn(profile, secret)).toBe(true)
      expect(isIn(kept, secret)).toBe(false)
      expect(kept).toEqual(plain(profile)?.profile)
    })

    it("says so if it can't be read, and leaves it out", async () => {
      const profile = new Uint8Array(200)
      const { output, losses } = await encodePng({ ...picture(() => 255), profile })
      expect(losses).toEqual(["colors"])
      expect((await read(output.blob)).profile).toBeUndefined()
    })
  })
})
