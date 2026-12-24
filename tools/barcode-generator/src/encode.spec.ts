import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { valuesOf } from "./code128.ts"
import { read } from "./decode.fixture.ts"
import { encode, type Barcode, type Type } from "./encode.ts"
import { layOut } from "./layout.ts"
import { toPng } from "./png.ts"

const made = (typed: string, type: Type): Barcode => {
  const code = encode(typed, type)
  if ("problem" in code) throw new Error(code.problem)
  return code
}

/** What another program reads, in the smallest picture that the page makes. */
const scan = async (typed: string, type: Type, labelled = true) =>
  read(await toPng(layOut(made(typed, type), labelled), 2, 0.33), type)

const every = (first: string, last: string): string =>
  Array.from({ length: last.charCodeAt(0) - first.charCodeAt(0) + 1 }, (_, index) =>
    String.fromCharCode(first.charCodeAt(0) + index),
  ).join("")

const numbers = (length: number, count: number): string[] =>
  Array.from({ length: count }, (_, seed) =>
    Array.from({ length }, (_digit, at) => (seed * 7 + at * (seed + 3) + (at >> 1)) % 10).join(""),
  )

describe("a barcode", () => {
  it("is read by another program as it was typed, whatever is in it", async () => {
    const samples: [string, Type][] = [
      [every(" ", "O"), "code128"],
      [every("P", "~"), "code128"],
      ["0012345678901234567", "code128"],
      ["A1", "code128"],
      ["12AB3456789C01", "code128"],
      ["0123456789ABCDEFGHIJKLMNOPQRS", "code39"],
      ["TUVWXYZ-. $/+%", "code39"],
    ]
    const found = await Promise.all(samples.map(([text, type]) => scan(text, type)))
    expect(found).toEqual(samples.map(([text]) => text))
  })

  it("is read with each first digit, and without its text", async () => {
    for (const [type, length] of [
      ["ean13", 12],
      ["ean8", 7],
      ["upca", 11],
      ["itf14", 13],
    ] as const) {
      const starts = numbers(length, 10).map((digits, first) => `${first}${digits.slice(1)}`)
      // oxlint-disable-next-line no-await-in-loop
      const found = await Promise.all(starts.map((text, index) => scan(text, type, index % 2 > 0)))
      expect(found).toEqual(starts.map((text) => made(text, type).text))
    }
  })
})

describe("the bars", () => {
  it("are those that other generators draw", () => {
    // Widths of the bars and gaps in turn, on which JsBarcode and BWIPP agree. Those of an ITF-14 are in
    // halves of a module. Both agree on which are wide, and 5 halves is what GS1 aims for.
    const known: [Type, string, string][] = [
      ["ean13", "4006381333931", "11132111123111414113121122211111141114111411311214112221111"],
      ["ean13", "9780201379624", "11113123121112321221123222111111141113123112111421221132111"],
      ["upca", "036000291452", "11132111411111432113211321111111212231122221113212312122111"],
      ["ean8", "96385074", "1113112111414111213111111231321113121132111"],
      [
        "code39",
        "-. $/+%",
        "13113131111311113131331111311113311131111313131111131311131113111313111113131311131131311",
      ],
      [
        "code128",
        "Wikipedia",
        "2112143113211421122412111421121112421122141412211421121211244212112331112",
      ],
      ["code128", "AB12345678", "2112141113231311231131411122321311233311212411123121132331112"],
      [
        "itf14",
        "15400141288763",
        "22225522252252222255255225225252252522522255255222255252222255252555522222522",
      ],
    ]
    for (const [type, text, widths] of known) {
      const drawn = made(text, type)
        .modules.match(/1+|0+/g)
        ?.map((run) => run.length)
      expect(drawn?.join(""), `${type} ${text}`).toBe(widths)
    }
  })
})

describe("Code 128", () => {
  it("writes digits in pairs where that is shorter", () => {
    // Start, 6 values and the checksum, where letters alone would take 11.
    expect(valuesOf("AB12345678")).toEqual([104, 33, 34, 99, 12, 34, 56, 78, expect.any(Number)])
    expect(valuesOf("1234")).toEqual([105, 12, 34, 82])
    expect(valuesOf("A12B")).toHaveLength(6)
  })
})

describe("the check digit", () => {
  it("is added, or taken as typed", () => {
    expect(made("590123412345", "ean13").text).toBe("5901234123457")
    expect(made("590-1234 123457", "ean13").text).toBe("5901234123457")
    expect(made("03600029145", "upca").text).toBe("036000291452")
    expect(made("9638507", "ean8").text).toBe("96385074")
    expect(made("1540014128876", "itf14").text).toBe("15400141288763")
  })

  context("when it doesn't fit", () => {
    it("says which one would", () => {
      expect(encode("5901234123456", "ean13")).toEqual({ problem: "check", last: "6", right: 7 })
    })
  })
})

describe("a text that can't be a barcode", () => {
  it("is refused, with what is wrong", () => {
    expect(encode("Żółw", "code128")).toEqual({ problem: "letters", letters: ["Ż", "ó", "ł"] })
    expect(encode("59O1", "ean13")).toEqual({ problem: "letters", letters: ["O"] })
    expect(encode("A_B", "code39")).toEqual({ problem: "letters", letters: ["_"] })
    expect(encode("a".repeat(81), "code128")).toEqual({ problem: "long", used: 81, most: 80 })
    expect(encode("12345678901234", "ean13")).toEqual({ problem: "long", used: 14, most: 13 })
    expect(encode("5901", "ean13")).toEqual({ problem: "short", used: 4, least: 12 })
  })

  it("is told from a table's cells, and from a book's number with the small one beside it", () => {
    expect(encode("A1\tA2", "code128")).toEqual({ problem: "tab" })
    expect(encode("978020137962451299", "ean13")).toEqual({ problem: "extra", digits: 5 })
    expect(encode("977123456700304", "ean13")).toEqual({ problem: "extra", digits: 2 })
    expect(encode("03600029145212", "upca")).toEqual({ problem: "extra", digits: 2 })
    expect(encode("15400141288763", "upca")).toEqual({ problem: "long", used: 14, most: 12 })
    expect(encode("978020137962351299", "ean13")).toEqual({ problem: "long", used: 18, most: 13 })
  })

  it("loses what nobody can see", () => {
    expect(made("\u202D5901234123457\u202C", "ean13").text).toBe("5901234123457")
    expect(made("590\u20111234\u2013123457", "ean13").text).toBe("5901234123457")
    expect(made("Box\u00A07\u200B", "code128").text).toBe("Box 7")
    expect(made("５９０1234123457", "ean13").text).toBe("5901234123457")
  })

  it("gets capitals for Code 39, which has no small letters", () => {
    expect(made("abc-1", "code39").text).toBe("ABC-1")
  })
})
