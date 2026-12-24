import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { isRich } from "./colors.ts"

const latin = (text: string) => Buffer.from(text, "latin1")

/** A color profile with nothing but its red, as X, Y and Z. */
const profile = (...red: number[]): Buffer => {
  const bytes = Buffer.alloc(164)
  bytes.writeUInt32BE(1, 128)
  bytes.write("rXYZ", 132)
  bytes.writeUInt32BE(144, 136)
  bytes.writeUInt32BE(20, 140)
  red.forEach((value, axis) => bytes.writeInt32BE(Math.round(value * 65536), 152 + axis * 4))
  return bytes
}
const srgb = profile(0.4361, 0.2225, 0.0139)
const p3 = profile(0.5151, 0.2412, -0.0011)

const jpeg = (icc: Buffer) => {
  const data = Buffer.concat([latin("ICC_PROFILE\0\u0001\u0001"), icc])
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe2, 0, data.length + 2]),
    data,
    Buffer.from([0xff, 0xda]),
  ])
}

const chunk = (name: string, data: Buffer) => {
  const [head, checksum] = [Buffer.alloc(4), Buffer.alloc(4)]
  head.writeUInt32BE(data.length)
  return Buffer.concat([head, latin(name), data, checksum])
}

const png = (bits: number, ...more: Buffer[]) =>
  Buffer.concat([
    latin("\u0089PNG\r\n\u001a\n"),
    chunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, bits, 2, 0, 0, 0])),
    ...more,
    chunk("IEND", Buffer.alloc(0)),
  ])
const icc = (data: Buffer) => chunk("iCCP", Buffer.concat([latin("name\0\0"), deflateSync(data)]))

const webp = (data: Buffer) => {
  const [size, length] = [Buffer.alloc(4), Buffer.alloc(4)]
  size.writeUInt32LE(data.length + 12)
  length.writeUInt32LE(data.length)
  return Buffer.concat([latin("RIFF"), size, latin("WEBPICCP"), length, data])
}

describe("isRich", () => {
  it("finds colors that not every screen can show", async () => {
    expect(await isRich(jpeg(p3), "jpeg")).toBe(true)
    expect(await isRich(webp(p3), "webp")).toBe(true)
    expect(await isRich(png(8, icc(p3)), "png")).toBe(true)
    expect(await isRich(png(8, chunk("cICP", Buffer.from([12, 13, 0, 1]))), "png")).toBe(true)
  })

  it("finds a PNG with finer steps", async () => {
    expect(await isRich(png(16), "png")).toBe(true)
  })

  context("when an image has the usual colors", () => {
    it("says so, with a profile or without", async () => {
      expect(await isRich(jpeg(srgb), "jpeg")).toBe(false)
      expect(await isRich(webp(srgb), "webp")).toBe(false)
      expect(await isRich(png(8, icc(srgb)), "png")).toBe(false)
      expect(await isRich(png(8, chunk("cICP", Buffer.from([1, 13, 0, 1]))), "png")).toBe(false)
      expect(await isRich(png(8), "png")).toBe(false)
    })
  })

  context("when a profile is damaged", () => {
    it("doesn't mind", async () => {
      expect(await isRich(jpeg(p3.subarray(0, 140)), "jpeg")).toBe(false)
      expect(await isRich(png(8, chunk("iCCP", latin("name\0\0junk"))), "png")).toBe(false)
    })
  })
})
