import { inflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { read } from "./decode.fixture.ts"
import { widthOf } from "./picture.ts"
import { rowsOf, toPng } from "./png.ts"
import { encode } from "./qr/encode.ts"

const codeOf = (text: string) => {
  const result = encode(text, "M")
  if ("tooLong" in result) throw new Error("The text is too long.")
  return result.code
}

describe("toPng", () => {
  it.each([
    [512, "https://example.com"],
    [1024, "Zażółć gęślą jaźń ".repeat(20).trim()],
    [512, "a".repeat(2331)],
    [2048, "a".repeat(2331)],
  ])("makes a picture of %d pixels that another program reads", async (pixels, text) => {
    const png = await toPng(codeOf(text), pixels)
    const bytes = Buffer.from(await png.arrayBuffer())
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([pixels, pixels])
    expect(await read(png)).toMatchObject({ text })
  })

  it("compresses the rows as PNG asks", async () => {
    const code = codeOf("a")
    const bytes = Buffer.from(await (await toPng(code, 100)).arrayBuffer())
    const length = bytes.readUInt32BE(33)
    expect(bytes.toString("latin1", 37, 41)).toBe("IDAT")
    expect(inflateSync(bytes.subarray(41, 41 + length))).toEqual(Buffer.from(rowsOf(code, 100)))
  })
})

describe("rowsOf", () => {
  const code = codeOf("a")

  it("leaves a margin of at least four squares around", () => {
    // 21 squares and a margin of 8 fit three times into 100 pixels: 63 of them, and 18 on the left.
    const rows = rowsOf(code, 100)
    const stride = 14
    const isDark = (x: number, y: number) =>
      ((rows[y * stride + 1 + (x >>> 3)] ?? 0) & (0x80 >>> (x & 7))) === 0
    expect([isDark(17, 18), isDark(18, 17), isDark(18, 18), isDark(38, 18)]).toEqual([
      false,
      false,
      true,
      true,
    ])
  })

  context("when the squares would be smaller than a pixel", () => {
    it("refuses", () => {
      expect(() => rowsOf(code, widthOf(code) - 1)).toThrow("too small")
    })
  })
})
