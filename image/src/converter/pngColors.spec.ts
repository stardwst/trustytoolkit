import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { profileFor } from "../color.ts"
import { ascii, concat } from "../fixtures.ts"
import { colorsOf } from "./pngColors.ts"

const long = (...values: number[]): Uint8Array =>
  Uint8Array.from(
    values.flatMap((value) => [value >>> 24, (value >> 16) & 255, (value >> 8) & 255, value & 255]),
  )

const from = (parts: Record<string, Uint8Array>, isGray = false) =>
  colorsOf((name) => parts[name], isGray)

const packed = (profile: Uint8Array) => concat("name\0\0", Uint8Array.from(deflateSync(profile)))

const displayP3 = profileFor(12, 13, 0) as Uint8Array
/** Display P3's points, as a PNG has them: the white first. */
const points = long(31_270, 32_900, 68_000, 32_000, 26_500, 69_000, 15_000, 6000)

/** The part of a profile that has this name. */
const partOf = (profile: Uint8Array | undefined, name: string): number[] => {
  if (!profile) return []
  const view = new DataView(profile.buffer, profile.byteOffset)
  const nameAt = (at: number) => String.fromCharCode(...profile.subarray(at, at + 4))
  const entry = Array.from({ length: view.getUint32(128) }, (_, index) => 132 + index * 12)
  const at = entry.find((place) => nameAt(place) === name) ?? 0
  const start = view.getUint32(at + 4)
  return [...profile.subarray(start, start + view.getUint32(at + 8))]
}

describe("the colors that a PNG states", () => {
  it("are those of screens if it says nothing, or that", async () => {
    expect(await from({})).toEqual({ losses: [] })
    expect(await from({ sRGB: Uint8Array.of(0), gAMA: long(100_000) })).toEqual({ losses: [] })
  })

  it("can be a profile, or the number of one, which goes first", async () => {
    const { profile, losses } = await from({ iCCP: packed(displayP3), gAMA: long(45_455) })
    expect([...(profile ?? [])]).toEqual([...displayP3])
    expect(losses).toEqual([])
    const both = { cICP: Uint8Array.of(1, 13, 0, 1), iCCP: packed(displayP3) }
    expect((await from(both)).profile).toBeUndefined()
    expect((await from({ cICP: Uint8Array.of(12, 13, 0, 1) })).profile).toEqual(displayP3)
  })

  it("can be a brightness curve, and three colors with their white", async () => {
    // 1.8, as the first Macs had.
    const { profile } = await from({ gAMA: long(55_556) })
    expect(partOf(profile, "rTRC")).toEqual([
      ...ascii("para"),
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      0xcc,
      0xcc,
    ])
    const wide = (await from({ gAMA: long(45_455), cHRM: points })).profile
    expect(partOf(wide, "gXYZ")).toEqual(partOf(displayP3, "gXYZ"))
  })

  context("when they are for shades of gray", () => {
    const curve = concat("curv", [0, 0, 0, 0, 0, 0, 0, 1, 1, 0xcd, 0, 0])
    const header = concat(new Uint8Array(12), "mntrGRAYXYZ ", new Uint8Array(104))
    const gray = concat(header, long(1), "kTRC", long(144, curve.length), curve)

    it("keeps their brightness in a profile for three colors", async () => {
      const { profile, losses } = await from({ iCCP: packed(gray) }, true)
      expect(partOf(profile, "gTRC")).toEqual([...curve])
      expect(losses).toEqual([])
    })
  })

  context("when they can't be kept", () => {
    it("says so", async () => {
      expect((await from({ iCCP: concat("name\0\0", "nonsense") })).losses).toEqual(["colors"])
      expect((await from({ cICP: Uint8Array.of(9, 16, 0, 1) })).losses).toEqual(["hdr"])
      const endless = packed(new Uint8Array(50_000_000))
      expect((await from({ iCCP: endless })).losses).toEqual(["colors"])
    })
  })

  it("leaves out numbers that make no sense", async () => {
    expect((await from({ gAMA: long(0) })).profile).toBeUndefined()
    expect((await from({ gAMA: long(1), cHRM: new Uint8Array(32) })).profile).toBeUndefined()
  })
})
