import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { formatJson } from "./format.ts"

const made = (text: string, indent?: string) => {
  const outcome = formatJson(text, indent)
  return "chunks" in outcome ? outcome.chunks.join("") : outcome.fault
}

/** Values of every kind, nested by chance but the same each time. */
const samples = (count: number): unknown[] => {
  let seed = 7
  const chance = (below: number) => {
    seed = (seed * 48_271) % 2_147_483_647
    return seed % below
  }
  const value = (depth: number): unknown => {
    const kind = chance(depth > 4 ? 5 : 7)
    if (kind === 0) return null
    if (kind === 1) return chance(2) === 0
    if (kind === 2) return (chance(2_000_000) - 1_000_000) / 10 ** chance(9)
    if (kind < 5)
      return String.fromCharCode(...Array.from({ length: chance(9) }, () => chance(900)))
    const items = Array.from({ length: chance(5) }, () => value(depth + 1))
    return kind === 5
      ? items
      : Object.fromEntries(items.map((item, index) => [`k${chance(99)}"\n${index}`, item]))
  }
  return Array.from({ length: count }, () => value(0))
}

describe("formatJson", () => {
  it("lays out as JSON.stringify does", () => {
    for (const sample of samples(2000)) {
      const compact = JSON.stringify(sample)
      const laidOut = JSON.stringify(sample, null, 2)
      expect(made(compact, "  ")).toBe(laidOut)
      expect(made(laidOut)).toBe(compact)
      expect(made(laidOut, "\t")).toBe(JSON.stringify(sample, null, "\t"))
    }
  })

  it("keeps everything but the space between entries", () => {
    const text = `{"b":12345678901234567890,"a":1.0,"10":1e400,"2":-0,"a":"\\u00e9\\/ x  y"}`
    expect(made(text)).toBe(text)
    expect(made(text, "  ")).toBe(
      `{\n  "b": 12345678901234567890,\n  "a": 1.0,\n  "10": 1e400,\n  "2": -0,\n  "a": "\\u00e9\\/ x  y"\n}`,
    )
  })

  it.each(["0", " true ", '"a"', "null", "[]", "[ ]", "{ }", "-1.5E+3"])("takes %j", (text) => {
    expect(made(text, "  ")).toBe(text.replaceAll(" ", ""))
  })

  it("accepts and refuses the same as JSON.parse", () => {
    const letters = [
      "{",
      "}",
      "[",
      "]",
      ",",
      ":",
      '"',
      '"a"',
      "1",
      "0",
      "-",
      ".",
      "e",
      " ",
      "null",
      "\\",
      "\n",
      "/",
    ]
    let seed = 11
    let valid = 0
    for (let index = 0; index < 60_000; index += 1) {
      let text = ""
      seed = (seed * 48_271) % 2_147_483_647
      for (let rest = seed, count = (seed % 7) + 1; count > 0; count -= 1) {
        text += letters[rest % letters.length]
        rest = Math.floor(rest / letters.length)
      }
      let expected = true
      try {
        JSON.parse(text)
        valid += 1
      } catch {
        expected = false
      }
      expect({ text, valid: typeof made(text) === "string" }).toEqual({ text, valid: expected })
    }
    expect(valid).toBeGreaterThan(500)
  })

  context("when it is broken", () => {
    it.each([
      ["", "value", 0],
      ["[1,,2]", "value", 3],
      ['{"a":}', "value", 5],
      ["[1, 2,]", "trailing", 5],
      ['{"a":1,\n}', "trailing", 6],
      ["[1 2]", "comma", 3],
      ['{"a":1 "b":2}', "comma", 7],
      ["[1}", "comma", 2],
      ["{a:1}", "name", 1],
      ["{,}", "name", 1],
      ['{"a" 1}', "colon", 5],
      ["{'a':1}", "quotes", 1],
      ["[“a”]", "quotes", 1],
      ["[1, // one\n2]", "comment", 4],
      ["[1 /* one */]", "comment", 3],
      ["# a\n[]", "comment", 0],
      ["[1,\u00a02]", "invisible", 3],
      ["[1\u200b]", "invisible", 2],
      ["\ufeff[]", "invisible", 0],
      ["[] // end", "comment", 3],
      ["[None]", "word", 1],
      ["[True]", "word", 1],
      ["[nulls]", "word", 1],
      ["[-Infinity]", "word", 1],
      ["[01]", "number", 1],
      ["[1.]", "number", 1],
      ["[.5]", "number", 1],
      ["[+1]", "number", 1],
      ["[1e]", "number", 1],
      ["[0x1F]", "number", 1],
      ['["a\nb"]', "open", 1],
      ['["a', "open", 1],
      ['["a\tb"]', "control", 3],
      ['["C:\\dir"]', "escape", 4],
      ['["\\u12g4"]', "escape", 2],
      ['{"a":[1,2', "unclosed", 5],
      ["[1,", "unclosed", 0],
      ['{"a"', "unclosed", 0],
      ['{"a":', "unclosed", 0],
      ['{"a":1}\n{"a":2}', "extra", 8],
      ["1 2", "extra", 2],
      ["[]]", "extra", 2],
    ])("says what is wrong with %j, and where", (text, mistake, offset) => {
      expect(made(text)).toEqual({ mistake, offset })
    })
  })

  context("when it is nested very deeply", () => {
    it("manages without space, and gives up before memory runs out", () => {
      const deep = "[".repeat(200_000) + "]".repeat(200_000)
      expect(made(deep)).toBe(deep)
      expect(made(deep, "    ")).toEqual({ mistake: "huge", offset: 0 })
    })
  })
})
