import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it } from "@trustytoolkit/utils/test"

import { twoTexts } from "./dice.fixture.ts"
import { changed, compareLines, nothingIgnored, type Ignore } from "./ignore.ts"
import { linesOf } from "./lines.ts"
import { finish } from "./work.ts"

const countOf = (first: string, second: string, ignore: Partial<Ignore>): number => {
  const all = { ...nothingIgnored, ...ignore }
  const fates = finish(compareLines(linesOf(first), linesOf(second), all))
  return [...fates.first, ...fates.second].filter((fate) => fate === changed).length
}

const pieces = ["a", "A", "b", "", " ", "a ", " a", "a\t", "a  b", "a b", "B"]
const ends = ["\n", "\n", "\n", " \n", "\r\n", ""]

describe("compareLines", () => {
  it.each([
    ["case", { case: true }, "Straße\nb", "STRASSE\nB", 2],
    ["case in other scripts", { case: true }, "ЇЖАК Ω", "їжак ω", 0],
    ["spaces before line breaks", { ends: true }, "a \t\r\n b\n", "a\n b", 0],
    ["no-break spaces too", { ends: true }, "a\u00A0\n", "a\n", 0],
    ["but not spaces in front", { ends: true }, " a\n", "a\n", 2],
    ["all white space", { space: true }, " a b\n", "ab\r\n", 0],
    ["but not zero-width spaces", { space: true }, "a\u200Bb", "ab", 2],
    ["blank lines", { blank: true }, "a\n\n \nb\n", "\na\nb\n\n\n", 0],
    ["but not a break inside a line", { blank: true }, "ab\n", "a\nb\n", 3],
  ])("ignores %s", (_, ignore, first, second, count) => {
    expect(countOf(first, second, ignore)).toBe(count)
  })

  it.each([
    ["nothing", {}, []],
    ["case", { case: true }, ["-i"]],
    ["white space at line ends", { ends: true }, ["-Z"]],
    ["all white space", { space: true }, ["-w"]],
    ["both", { case: true, space: true }, ["-i", "-w"]],
  ])("finds as many changes as diff when it ignores %s", (_, ignore, options) => {
    const folder = mkdtempSync(join(tmpdir(), "text-compare-"))
    const pairs = Array.from({ length: 300 }, (__, seed) => twoTexts(seed + 1, pieces, ends))
    for (const [index, side] of ["first", "second"].entries()) {
      mkdirSync(join(folder, side))
      pairs.forEach((pair, name) => writeFileSync(join(folder, side, `${name}`), pair[index] ?? ""))
    }
    const { stdout } = spawnSync("diff", ["-r", "-a", "-d", ...options, "first", "second"], {
      cwd: folder,
      env: { ...process.env, LC_ALL: "C" },
      encoding: "latin1",
    })
    rmSync(folder, { recursive: true })
    const theirs = stdout.split("\n").filter((line) => /^[<>]/.test(line)).length
    const ours = pairs.reduce((sum, [first, second]) => sum + countOf(first, second, ignore), 0)
    expect(theirs).toBeGreaterThan(100)
    expect(ours).toBe(theirs)
  })
})
