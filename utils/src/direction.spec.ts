import { directionOf } from "./direction.ts"
import { describe, expect, it } from "./test.ts"

describe("directionOf", () => {
  it.each([
    ["Hello שלום", "ltr"],
    ["你好", "ltr"],
    ["שלום Hello", "rtl"],
    ["1. “مرحبا”", "rtl"],
    ["𐴀𐴞", "rtl"],
    ["ࡀࡁ", "rtl"],
    ["", undefined],
    ["123 🎉", undefined],
  ])("goes by the first letter of %j", (text, direction) => {
    expect(directionOf(text)).toBe(direction)
  })
})
