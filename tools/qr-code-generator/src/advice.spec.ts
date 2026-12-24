import { describe, expect, it } from "@trustytoolkit/utils/test"

import { hasEdges, isDense, lacksScheme, printWidth } from "./advice.ts"
import { encode } from "./qr/encode.ts"

const codeOf = (length: number) => {
  const result = encode("a".repeat(length), "M")
  if ("tooLong" in result) throw new Error("The text is too long.")
  return result.code
}

describe("printWidth", () => {
  it.each([
    [1, 2],
    [250, 3],
    [2331, 7.5],
  ])("asks for more the more squares there are: %d letters, %d cm", (length, width) => {
    expect(printWidth(codeOf(length))).toBe(width)
  })
})

describe("isDense", () => {
  it("is about long texts, and not about links as people know them", () => {
    expect(isDense(codeOf(300))).toBe(false)
    expect(isDense(codeOf(1000))).toBe(true)
  })
})

describe("lacksScheme", () => {
  it.each(["example.com", "www.example.com/menu?a=1", "zażółć.pl", "example.com:8080 "])(
    "notices %s",
    (text) => expect(lacksScheme(text)).toBe(true),
  )

  it.each(["https://example.com", "me@example.com", "Hello. How are you?", "3.14", "Hello", ""])(
    "lets %s be",
    (text) => expect(lacksScheme(text)).toBe(false),
  )
})

describe("hasEdges", () => {
  it.each(["https://example.com\n", " example.com"])("notices %j", (text) =>
    expect(hasEdges(text)).toBe(true),
  )

  it.each(["https://example.com", "Hello ", "Note: call me "])("lets %j be", (text) =>
    expect(hasEdges(text)).toBe(false),
  )
})
