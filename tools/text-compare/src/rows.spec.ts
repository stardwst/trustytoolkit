import { describe, expect, it } from "@trustytoolkit/utils/test"

import { twoTexts } from "./dice.fixture.ts"
import { compareLines, nothingIgnored, type Ignore } from "./ignore.ts"
import { linesOf } from "./lines.ts"
import { kinds, layOut, none, rowAt, type Rows } from "./rows.ts"
import { finish } from "./work.ts"

const lay = (first: string, second: string, ignore: Partial<Ignore> = {}) => {
  const [before, after] = [linesOf(first), linesOf(second)]
  const fates = finish(compareLines(before, after, { ...nothingIgnored, ...ignore }))
  return finish(layOut(before, after, fates))
}

const listOf = (rows: Rows) => Array.from({ length: rows.length / 3 }, (_, at) => rowAt(rows, at))

const shapeOf = (rows: Rows) =>
  listOf(rows).map(({ first, second, kind }) =>
    [first === none ? "" : first + 1, second === none ? "" : second + 1, kind].join(" "),
  )

const { same, alike, edited, replaced } = kinds

describe("layOut", () => {
  it("tells a changed line from one that was removed or added", () => {
    const { split, single, counts } = lay(
      "one\nport: 80\nleft\ntwo\n",
      "one\nport: 8080\nnew\nmore\ntwo\n",
    )
    expect(counts).toEqual({ removed: 1, added: 2, edited: 1, alike: 0 })
    const start = [`1 1 ${same}`, `2 2 ${edited}`]
    expect(shapeOf(split)).toEqual([...start, `3 3 ${replaced}`, ` 4 ${replaced}`, `4 5 ${same}`])
    expect(shapeOf(single)).toEqual([
      ...start,
      `3  ${replaced}`,
      ` 3 ${replaced}`,
      ` 4 ${replaced}`,
      `4 5 ${same}`,
    ])
  })

  it("pairs a line with the one that looks the same", () => {
    const { split, counts } = lay("a b\nx y\n", "x\u00A0y\n")
    expect(counts).toEqual({ removed: 1, added: 0, edited: 1, alike: 0 })
    expect(shapeOf(split)).toEqual([`1  ${replaced}`, `2 1 ${edited}`])
  })

  it("pairs lines of long blocks where only the numbers differ", () => {
    const text = (first: number) =>
      Array.from({ length: 3000 }, (_, index) => `item number ${2 * index + first}\n`).join("")
    expect(lay(text(0), `new\n${text(1)}`).counts).toMatchObject({ added: 1, edited: 3000 })
  })

  it("takes a change of every line in a long text", () => {
    const text = (end: string) =>
      Array.from({ length: 150_000 }, (_, index) => `line ${index}${end}\n`).join("")
    expect(lay(text(""), text(" ")).counts).toMatchObject({ edited: 150_000 })
  })

  it("keeps lines that differ only in what is ignored, and counts them", () => {
    const { split, counts } = lay("A\n\nb\n", "a\nb\n", { case: true, blank: true })
    expect(counts).toEqual({ removed: 0, added: 0, edited: 0, alike: 2 })
    expect(shapeOf(split)).toEqual([`1 1 ${alike}`, `2  ${alike}`, `3 2 ${same}`])
  })

  it("has every line of both texts once and in order, whatever is ignored", () => {
    for (let seed = 1; seed <= 600; seed += 1) {
      const [first, second] = twoTexts(
        seed,
        ["a", "a b c", "A b d", "", " ", "x"],
        ["\n", " \n", ""],
      )
      const ignore = {
        case: seed % 2 === 0,
        ends: seed % 3 === 0,
        space: seed % 5 === 0,
        blank: seed % 7 < 3,
      }
      const { split, single, counts } = lay(first, second, ignore)
      for (const rows of [split, single]) {
        const all = listOf(rows)
        for (const [side, text] of [
          ["first", first],
          ["second", second],
        ] as const) {
          const lines = all.map((row) => row[side]).filter((line) => line !== none)
          expect(lines).toEqual(linesOf(text).map((_, index) => index))
        }
        const count = (kind: number) => all.filter((row) => row.kind === kind).length
        expect(count(edited)).toBe(counts.edited)
        expect(count(alike)).toBe(counts.alike)
      }
    }
  })
})
