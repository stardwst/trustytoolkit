import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { bitsOf, count, segment } from "./segments.ts"

describe("segment", () => {
  context("when a text is of one kind", () => {
    it.each([
      ["12345", "digits"],
      ["HELLO WORLD", "capitals"],
      ["Hello", "bytes"],
      ["你好", "bytes"],
    ])("keeps %s in one piece", (text, mode) => {
      expect(segment(text, 0)).toEqual([{ mode, text }])
    })
  })

  context("when a part is long enough to pay for its own piece", () => {
    it("splits there", () => {
      expect(segment("tel:0048123456789", 0)).toEqual([
        { mode: "bytes", text: "tel:" },
        { mode: "digits", text: "0048123456789" },
      ])
    })
  })

  context("when a part is too short for that", () => {
    it("leaves it where it is", () => {
      expect(segment("room 10", 0)).toEqual([{ mode: "bytes", text: "room 10" }])
    })
  })

  it("never takes more than the text in one piece", () => {
    for (const text of [
      "a1b22c333d4444e55555",
      "AB12cd34EF567890",
      "https://EXAMPLE.COM/0123456",
    ]) {
      const whole = count(bitsOf([{ mode: "bytes", text }], 0))
      expect(count(bitsOf(segment(text, 0), 0))).toBeLessThanOrEqual(whole)
    }
  })
})
