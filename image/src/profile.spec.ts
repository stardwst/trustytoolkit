import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { ascii, concat, png, webp, type Bytes } from "./fixtures.ts"
import { isUsual, isWide } from "./profile.ts"

const four = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255)
const fixed = (value: number) => four(Math.round(value * 65536))

type Colors = Record<"rXYZ" | "gXYZ" | "bXYZ", number[]>

const srgb: Colors = {
  rXYZ: [0.4361, 0.2225, 0.0139],
  gXYZ: [0.3851, 0.7169, 0.0971],
  bXYZ: [0.1431, 0.0606, 0.7141],
}
const p3: Colors = {
  rXYZ: [0.5151, 0.2412, -0.0011],
  gXYZ: [0.292, 0.6922, 0.0419],
  bXYZ: [0.1571, 0.0666, 0.7841],
}

const formula = concat(
  "para\0\0\0\0",
  [0, 3, 0, 0],
  ...[2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045].map(fixed),
)
const light = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
const table = concat(
  "curv\0\0\0\0",
  four(1024),
  ...Array.from({ length: 1024 }, (_, index) =>
    four(Math.round(light(index / 1023) * 65535)).slice(2),
  ),
)
const power = concat("curv\0\0\0\0", four(1), [2, 51])

const profile = (colors: Colors, curve: Bytes): Bytes => {
  const parts: [string, Bytes][] = [
    ...Object.entries(colors).map(([name, values]): [string, Bytes] => [
      name,
      concat("XYZ \0\0\0\0", ...values.map(fixed)),
    ]),
    ["rTRC", curve],
  ]
  const head = 132 + parts.length * 12
  const starts = parts.map((_, index) =>
    parts.slice(0, index).reduce((sum, [, data]) => sum + data.length, head),
  )
  return concat(
    new Uint8Array(128),
    four(parts.length),
    ...parts.map(([name, data], index) =>
      concat(name, four(starts[index] ?? 0), four(data.length)),
    ),
    ...parts.map(([, data]) => data),
  )
}

const tagged = (data: Bytes) =>
  png([["iCCP", concat("name\0\0", Uint8Array.from(deflateSync(data)))]])

describe("isUsual", () => {
  it("is true for a picture that is sRGB, whether it says so or not", async () => {
    expect(await isUsual(png(), "png")).toBe(true)
    expect(await isUsual(png([["sRGB", "\0"]]), "png")).toBe(true)
    expect(await isUsual(png([["cICP", Uint8Array.of(1, 13, 0, 1)]]), "png")).toBe(true)
    expect(await isUsual(png([["gAMA", Uint8Array.from(four(45_455))]]), "png")).toBe(true)
    expect(await isUsual(tagged(profile(srgb, formula)), "png")).toBe(true)
    expect(await isUsual(tagged(profile(srgb, table)), "png")).toBe(true)
    expect(await isUsual(webp(["ICCP", profile(srgb, table)]), "webp")).toBe(true)
  })

  context("when the numbers in the file stand for other colors", () => {
    it("is false", async () => {
      expect(await isUsual(tagged(profile(p3, formula)), "png")).toBe(false)
      expect(await isUsual(tagged(profile(srgb, power)), "png")).toBe(false)
      expect(await isUsual(webp(["ICCP", profile(p3, table)]), "webp")).toBe(false)
      expect(await isUsual(png([["cICP", Uint8Array.of(12, 13, 0, 1)]]), "png")).toBe(false)
      expect(await isUsual(png([["cHRM", "colors of an old screen"]]), "png")).toBe(false)
      expect(await isUsual(png([["gAMA", Uint8Array.from(four(100_000))]]), "png")).toBe(false)
    })
  })

  context("when a profile can't be read", () => {
    it("is false", async () => {
      expect(await isUsual(tagged(ascii("junk")), "png")).toBe(false)
      expect(await isUsual(png([["iCCP", "name\0\0junk"]]), "png")).toBe(false)
    })
  })
})

describe("isWide", () => {
  it("is true for colors that not every screen can show", () => {
    expect(isWide(profile(p3, formula))).toBe(true)
    expect(isWide(profile(srgb, power))).toBe(false)
  })
})
