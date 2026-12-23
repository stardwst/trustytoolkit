import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import {
  initial,
  isEnlarged,
  isStretched,
  isTooLarge,
  lock,
  shown,
  sizeFor,
  type Settings,
} from "./size.ts"

const wide = { width: 4000, height: 2252 }
const tall = { width: 2252, height: 4000 }
const set = (settings: Partial<Settings>): Settings => ({ ...initial, ...settings })

describe("the new size", () => {
  context("when proportions are kept", () => {
    it("follows the side that was typed, for each image", () => {
      const settings = set({ width: "1200" })
      expect(sizeFor(settings, wide)).toEqual({ width: 1200, height: 676 })
      expect(sizeFor(settings, tall)).toEqual({ width: 1200, height: 2131 })
      expect(sizeFor(set({ side: "height", height: "600" }), tall)).toEqual({
        width: 338,
        height: 600,
      })
    })

    it("never makes a side disappear", () => {
      expect(sizeFor(set({ width: "1" }), { width: 5000, height: 10 })).toEqual({
        width: 1,
        height: 1,
      })
    })
  })

  context("when they aren't", () => {
    it("needs both sides, and uses them as they are", () => {
      expect(sizeFor(set({ locked: false, width: "300" }), wide)).toBeUndefined()
      expect(sizeFor(set({ locked: false, width: "300", height: "400" }), wide)).toEqual({
        width: 300,
        height: 400,
      })
    })
  })

  context("when it is in percent", () => {
    it("scales both sides", () => {
      expect(sizeFor(set({ unit: "percent", percent: "50" }), wide)).toEqual({
        width: 2000,
        height: 1126,
      })
    })
  })

  it.each(["", "0", "12.5", "-3", "abc", "16001"])("isn't there for a width of %j", (width) => {
    expect(sizeFor(set({ width }), wide)).toBeUndefined()
  })

  it("has an end", () => {
    expect(isTooLarge({ width: 16_000, height: 6000 })).toBe(false)
    expect(isTooLarge({ width: 16_000, height: 8000 })).toBe(true)
    expect(isTooLarge({ width: 300, height: 20_000 })).toBe(true)
  })
})

describe("what the fields show", () => {
  const settings = set({ width: "1200" })

  it("fills in the other side if it is the same for all images", () => {
    expect(shown(settings, "height", [wide, wide])).toBe("676")
    expect(shown(settings, "height", [wide, tall])).toBe("")
  })

  context("when the proportions are unlocked", () => {
    it("keeps the numbers on the screen", () => {
      expect(lock(settings, false, [wide])).toMatchObject({ width: "1200", height: "676" })
    })
  })
})

describe("warnings", () => {
  it("come with a size larger than the original", () => {
    expect(isEnlarged(wide, { width: 5000, height: 2000 })).toBe(true)
    expect(isEnlarged(wide, wide)).toBe(false)
  })

  it("come with other proportions, but not with rounding", () => {
    expect(isStretched(wide, { width: 1000, height: 1000 })).toBe(true)
    expect(isStretched(wide, { width: 1200, height: 676 })).toBe(false)
    expect(isStretched(wide, { width: 3, height: 2 })).toBe(false)
  })
})
