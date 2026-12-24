import { describe, expect, it } from "@trustytoolkit/utils/test"

import { hasEdges, hasHidden, isBroken, isDense, lacksScheme, printWidth } from "./advice.ts"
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
  it.each([
    "example.com",
    "www.example.com/menu?a=1",
    "zażółć.pl",
    "example.com:8080 ",
    "उदाहरण.परीक्षा",
    "ตัวอย่าง.ไทย",
    "example.xn--p1ai",
    "192.168.1.5/menu",
    "example.com\u200B",
  ])("notices %s", (text) => expect(lacksScheme(text)).toBe(true))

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

describe("hasHidden", () => {
  it.each([
    "https://example.com\u200B",
    "\u200Bhttps://example.com",
    "https://example.com\u2060",
    "https://example.com/a\u200Eb",
    "\u200Fexample.com",
    "https://exam\u00ADple.com",
    "\uFEFFhttps://example.com",
    "https://example.com\u200D",
    "https://example.com/a b\u200B",
  ])("notices %j", (text) => expect(hasHidden(text)).toBe(true))

  it.each([
    "https://example.com",
    "Hello\u200B",
    "https://example.com/می\u200Cخواهم",
    "https://example.com/👨\u200D👩\u200D👧/❤\uFE0F",
  ])("lets %j be", (text) => expect(hasHidden(text)).toBe(false))
})

describe("isBroken", () => {
  it.each(["https://example.com/a\nb", "https://example.com/a b", " HTTP://example.com/a\u00A0b"])(
    "notices %j",
    (text) => expect(isBroken(text)).toBe(true),
  )

  it.each(["https://example.com/a ", "See https://example.com", "WIFI:S:My net;;"])(
    "lets %j be",
    (text) => expect(isBroken(text)).toBe(false),
  )
})
