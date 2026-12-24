import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { gamma, screenProfile, srgb, srgbPrimaries } from "../color.ts"
import { onScreen, stored } from "./onScreen.ts"

const withCurve = (curve: Parameters<typeof screenProfile>[1]) =>
  screenProfile(srgbPrimaries, curve)

/** A curve as ICC profiles have it: no numbers, one exponent, or a table. */
const listed = (...numbers: number[]): Uint8Array =>
  Uint8Array.from([
    ...new TextEncoder().encode("curv"),
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    numbers.length,
    ...numbers.flatMap((number) => [number >> 8, number & 255]),
  ])

describe("onScreen", () => {
  it.each([
    ["an exponent of 1", gamma(1)],
    ["no numbers", listed()],
    ["1 as its only number", listed(256)],
    ["a table that grows evenly", listed(0, 32_768, 65_535)],
  ])("moves colors in proportion to light, written as %s", (_, curve) => {
    const moved = onScreen(withCurve(curve))
    for (const value of [0, 0.1, 0.5, 1]) expect(moved?.tone(value)).toBeCloseTo(stored(value), 3)
  })

  it("gives a profile with the curve of screens, and leaves the rest", () => {
    const profile = withCurve(gamma(1))
    const moved = onScreen(profile)!.profile
    expect(new DataView(moved.buffer).getUint32(0)).toBe(moved.length)
    expect(moved.subarray(4, 84)).toEqual(profile.subarray(4, 84))
    // With it, the numbers are no longer in proportion to light.
    expect(onScreen(moved)).toBeUndefined()
  })

  context("when there is nothing to move, or no telling how", () => {
    it("leaves the profile alone", () => {
      expect(onScreen(withCurve(srgb))).toBeUndefined()
      expect(onScreen(withCurve(gamma(1.8)))).toBeUndefined()
      expect(onScreen(withCurve(gamma(2.2)))).toBeUndefined()
      expect(onScreen(new Uint8Array(200))).toBeUndefined()
      expect(onScreen(withCurve(gamma(1)).slice(0, 300))).toBeUndefined()
    })
  })
})
