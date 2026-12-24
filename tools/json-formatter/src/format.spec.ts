import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { formatJson } from "./format.ts"

const made = (text: string, indent?: string) => {
  const outcome = formatJson(text, indent)
  if ("huge" in outcome) return "huge"
  return "chunks" in outcome ? outcome.chunks.join("") : outcome.fault
}

/** Numbers by chance, but the same each time. */
const chances = (seed: number) => {
  let state = seed
  return (below: number) => {
    state = (state * 48_271) % 2_147_483_647
    return state % below
  }
}

const numbers = [
  "0", "-0", "1.0", "-0.0", "1E+2", "1e-0", "1e400", "1.10", "12345678901234567890",
  "0.1e-400", "3.14159265358979323846264338327950288",
] // prettier-ignore

/** Parts of a text between quotes, in spellings that `JSON.stringify` would never use. */
const letters = [
  "a", "é", "漢字", "🎉", " ", "  ", "\\u0041", "\\u00E9", "\\u00e9", "\\/", "/", "\\\\", '\\"', "\\n",
  "\\ud83d\\ude00", "\\ud800", "\\u0000", "\u2028", "\u2029", "\uFEFF", "\u00A0", "\u200B", "\u007F",
  "{", "}", "[", "]", ",", ":", "//", "/*", "\\u2028", "\uFFFD",
] // prettier-ignore

const names = ['""', '"a"', '"a"', '"\\u0061"', '"1"', '"0"', '"10"', '"__proto__"', '"toString"']

/** JSON as text of every kind, and not made from values, which would lose how it was written. */
const texts = (count: number): string[] => {
  const chance = chances(7)
  const one = (list: readonly string[]) => list[chance(list.length)] ?? ""
  const many = (most: number, make: () => string) => Array.from({ length: chance(most + 1) }, make)
  const space = () => (chance(3) === 0 ? many(3, () => one([" ", "\t", "\n", "\r"])).join("") : "")
  const string = () => `"${many(6, () => one(letters)).join("")}"`
  const value = (depth: number): string => {
    const kind = chance(depth > 5 ? 5 : 9)
    if (kind === 0) return one(["true", "false", "null"])
    if (kind < 3) return one(numbers)
    if (kind < 5) return string()
    const inside = () => space() + value(depth + 1) + space()
    if (kind < 7) return `[${space()}${many(4, inside).join(",")}]`
    const entry = () => `${space()}${chance(2) === 0 ? one(names) : string()}${space()}:${inside()}`
    return `{${space()}${many(4, entry).join(",")}}`
  }
  return Array.from({ length: count }, () => space() + value(0) + space())
}

/** What the text is made of, as it is written. It shares nothing with the code that it checks. */
const tokensOf = (text: string): string[] =>
  text.match(/"(?:[^"\\]|\\[\s\S])*"|[^\s"{}[\],:]+|[{}[\],:]/g) ?? []

describe("formatJson", () => {
  it("keeps every part of a text as it is written", () => {
    for (const text of texts(5000)) {
      const compact = made(text)
      const laidOut = made(text, "  ")
      if (typeof compact !== "string" || typeof laidOut !== "string") throw new Error(text)
      expect(tokensOf(compact)).toEqual(tokensOf(text))
      expect(tokensOf(laidOut)).toEqual(tokensOf(text))
      expect(made(laidOut)).toBe(compact)
      expect(made(compact, "  ")).toBe(laidOut)
    }
  })

  it("lays out as JSON.stringify does", () => {
    for (const text of texts(3000)) {
      const value: unknown = JSON.parse(text)
      const compact = JSON.stringify(value)
      expect(made(compact)).toBe(compact)
      expect(made(compact, "  ")).toBe(JSON.stringify(value, null, 2))
      expect(made(compact, "\t")).toBe(JSON.stringify(value, null, "\t"))
    }
  })

  it("keeps long texts whole, and what follows them", () => {
    const long = `["${"\\u00E9 é".repeat(20_000)}","after",1.0]`
    expect(made(long) === long).toBe(true)
  })

  it("writes half a character as an escape, which means the same", () => {
    const text = '{"\uD83D":"a\uDE00b","🎉":"\\\uD83D"}'.replace("\\", "")
    const result = made(text)
    expect(result).toBe('{"\\ud83d":"a\\ude00b","🎉":"\\ud83d"}')
    expect(JSON.parse(result as string)).toEqual(JSON.parse(text))
    expect(made('["\\\uD83D"]')).toEqual({ mistake: "escape", offset: 2 })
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

  it("accepts and refuses the same as JSON.parse", { timeout: 30_000 }, () => {
    const pieces = [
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
        text += pieces[rest % pieces.length]
        rest = Math.floor(rest / pieces.length)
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
      ["{a:1}", "bare", 1],
      ["{1:1}", "bare", 1],
      ['{"a":1,000}', "thousands", 7],
      ["[1,000]", "thousands", 3],
      ["[1,00]", "number", 3],
      ["[1，2]", "lookalike", 2],
      ['{"a"：1}', "lookalike", 4],
      ["[−1]", "lookalike", 1],
      ["｛}", "lookalike", 0],
      ["<!DOCTYPE html>", "markup", 0],
      [" <a>", "markup", 1],
      ["[<a>]", "start", 1],
      ["[(1,2)]", "start", 1],
      ["[1, …]", "start", 4],
      ["[\0]", "invisible", 1],
      ['{\\"a\\":1}', "escaped", 1],
      ['[\\"a\\"]', "escaped", 1],
      ["eyJhbGciOiJIUzI1NiJ9.e30.x", "other", 0],
      ["name: x", "other", 0],
      ["const a = {}", "other", 0],
      ["---\na: 1", "other", 0],
      ["None", "word", 0],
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

  context("when a name is in an object twice", () => {
    const repeated = (text: string) => {
      const outcome = formatJson(text, undefined)
      if (!("chunks" in outcome) || outcome.repeated === undefined) return undefined
      return [outcome.repeated.start, text.slice(outcome.repeated.start, outcome.repeated.end)]
    }

    it.each([
      ['{"a":1,"b":2,"a":3,"b":4}', [13, '"a"']],
      ['{"a":1,"\\u0061":2}', [7, '"\\u0061"']],
      ['[{"a":{"a":1,"b":2}},{"b":[{"b":1}],"b":1}]', [36, '"b"']],
      ['{"a":{"a":1},"b":[{"a":1},{"a":1}]}', undefined],
      ['{"a":1,"A":2,"":3," ":4,"__proto__":5,"toString":6}', undefined],
    ])("finds the first in %j", (text, place) => {
      expect(repeated(text)).toEqual(place)
    })

    it("finds it among many", () => {
      const many = Array.from({ length: 100_000 }, (_, index) => `"${index}":0`).join(",")
      expect(repeated(`{${many}}`)).toBeUndefined()
      expect(repeated(`{${many},"77":0}`)).toEqual([many.length + 2, '"77"'])
    })
  })

  context("when it is nested very deeply", () => {
    it("manages without space, and gives up before memory runs out", () => {
      const deep = "[".repeat(200_000) + "]".repeat(200_000)
      expect(made(deep)).toBe(deep)
      expect(made(deep, "    ")).toBe("huge")
    })

    it("still says first what is broken", () => {
      expect(made("[".repeat(20_000), "  ")).toEqual({ mistake: "unclosed", offset: 19_999 })
    })
  })
})
