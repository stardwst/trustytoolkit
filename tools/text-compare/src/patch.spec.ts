import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterAll, beforeAll, context, describe, expect, it } from "@trustytoolkit/utils/test"

import { changesIn } from "./changes.ts"
import { twoTexts } from "./dice.fixture.ts"
import { blocksOf } from "./hunks.ts"
import { linesOf } from "./lines.ts"
import { patchOf } from "./patch.ts"
import { finish } from "./work.ts"

const patchFor = (name: string, first: string, second: string): string => {
  const [before, after] = [linesOf(first), linesOf(second)]
  const changes = finish(changesIn(before, after))
  return patchOf(name, before, after, blocksOf(changes)).join("")
}

const env = {
  ...process.env,
  LC_ALL: "C",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
}

const written = [
  ["", ""],
  ["", "a\n"],
  ["", "a"],
  ["a\n", ""],
  ["a", ""],
  ["a", "a\n"],
  ["a\n", "a"],
  ["a\n\n", "a\n"],
  ["a\r\nb\r\n", "a\nb\n"],
  ["a\r\nb\nc\r\n", "a\nb\r\nc"],
  ["\uFEFFa\nb\n", "a\nb\n"],
  ["a\nb\n", "\uFEFFa\nb\n"],
  ["a\0b\n\0\n", "a\0c\n\0\0\n"],
  ["\0", ""],
  ["a\rb\r", "a\rc\r"],
  ["\r", "\r\n"],
  ["\uD83D\n1\n", "\uDE00\n1\n2\n"],
  ["\uD83D\n1\n", "\uDE00\n1\n"],
  ["one\u2028two\n", "one\u2029two\n"],
  ["-- a\n++ b\n", "--- a\n+++ b\n@@ -1 +1 @@\n"],
  ["\\ No newline at end of file\n", "\\ No newline at end of file"],
  ["diff --git a/x b/x\n", "Index: x\n"],
  ["é\n", "e\u0301\n"],
] as const

const pieces = [
  "a",
  "b",
  "",
  " ",
  "\t",
  "}",
  "\u00A0",
  "\0",
  "\uFEFF",
  "\uD800",
  "é",
  "-",
  "+x",
  "\r",
]
const ends = ["\n", "\n", "\n", "\r\n", "\r\n", "\r", ""]

const pairs = [
  ...written,
  ...Array.from({ length: 1200 }, (_, seed) => twoTexts(seed + 1, pieces, ends)),
]

const changedLines = (patch: string): number =>
  patch.split("\n").filter((line) => /^[-+](?!-- [ab]\/|\+\+ [ab]\/)/.test(line)).length

describe("patchOf", () => {
  context("with the programs that read it", () => {
    const folder = mkdtempSync(join(tmpdir(), "text-compare-"))
    const nameOf = (index: number) => `${index}.txt`
    const read = (side: string, index: number) => readFileSync(join(folder, side, nameOf(index)))
    let patches: string[] = []

    beforeAll(() => {
      patches = pairs.map(([first, second], index) => patchFor(nameOf(index), first, second))
      for (const side of ["first", "second", "patch", "git"]) mkdirSync(join(folder, side))
      pairs.forEach(([first, second], index) => {
        for (const side of ["first", "patch", "git"]) {
          writeFileSync(join(folder, side, nameOf(index)), first)
        }
        writeFileSync(join(folder, "second", nameOf(index)), second)
      })
      writeFileSync(join(folder, "all.diff"), patches.join(""))
    })
    afterAll(() => rmSync(folder, { recursive: true }))

    const expectSecond = (side: string) => {
      const wrong = pairs.filter((_, index) => !read(side, index).equals(read("second", index)))
      expect(wrong).toEqual([])
    }

    it("turns the first text into the second with patch, byte for byte", () => {
      execFileSync("patch", ["-p1", "--fuzz=0", "-i", "../all.diff"], {
        cwd: join(folder, "patch"),
        env,
      })
      expectSecond("patch")
    })

    it("turns the first text into the second with git apply, byte for byte", () => {
      execFileSync("git", ["apply", "--whitespace=nowarn", "../all.diff"], {
        cwd: join(folder, "git"),
        env: { ...env, GIT_CEILING_DIRECTORIES: folder },
      })
      expectSecond("git")
    })

    it("changes as few lines as diff can", () => {
      const { stdout } = spawnSync("diff", ["-r", "-a", "-d", "-U3", "first", "second"], {
        cwd: folder,
        env,
        encoding: "latin1",
        maxBuffer: 100_000_000,
      })
      const theirs = new Map(
        stdout
          .split(/^diff .*\/(?=\d+\.txt$)/m)
          .slice(1)
          .map((part) => {
            const [name = "", , , ...lines] = part.split("\n")
            return [name, lines.filter((line) => /^[-+]/.test(line)).length]
          }),
      )
      expect(theirs.size).toBeGreaterThan(1000)
      const more = pairs.flatMap((pair, index) => {
        // Half a character can't be in a file, so two of them can be the same there and not here.
        if (!pair.every((text) => text.isWellFormed())) return []
        const ours = changedLines(patches[index] ?? "")
        const least = theirs.get(nameOf(index)) ?? 0
        return ours === least ? [] : [{ pair, ours, least }]
      })
      expect(more).toEqual([])
    })
  })

  it("writes what diff writes", () => {
    expect(patchFor("list.txt", "1\n2\n3\n4\n5\n6\n", "1\n2\n3\n4\nfive\n6")).toBe(
      [
        "diff --git a/list.txt b/list.txt",
        "--- a/list.txt",
        "+++ b/list.txt",
        "@@ -2,5 +2,5 @@",
        " 2",
        " 3",
        " 4",
        "-5",
        "-6",
        "+five",
        "+6",
        "\\ No newline at end of file",
        "",
      ].join("\n"),
    )
  })

  it("is empty for texts that are the same", () => {
    expect(patchFor("a.txt", "a\nb", "a\nb")).toBe("")
  })
})
