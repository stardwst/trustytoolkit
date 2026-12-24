import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Compressed, Strength } from "./compress.ts"
import { report } from "./report.ts"

const words = {
  result: "Now {size}, {percent} smaller",
  same: "Already as small as it gets at this setting",
  under: "Already under the limit: {size}",
  shrunk: "{dimensions} pixels, to fit the limit",
  turned: "Turned upright, now {size}",
  mended: "It was slightly damaged, so it was written anew: {size}",
  losses: { colors: "Its strongest colors are weaker", hdr: "It may look duller" },
  over: "Couldn't get under the limit. This is the smallest: {size}",
}

const before = { width: 4000, height: 3000, size: 2_000_000 }
const made = (size: number, rest: Partial<Compressed> = {}): Compressed => ({
  format: "jpeg",
  width: 4000,
  height: 3000,
  kept: false,
  fits: true,
  blob: new Blob([new Uint8Array(size)]),
  ...rest,
})
const say = (result: Compressed, limit?: number) =>
  report(before, result, limit === undefined ? { strength: "balanced" } : { limit }, words, "en")

describe("report", () => {
  it("compares the new file with the original", () => {
    expect(say(made(500_000))).toEqual(["Now 500 kB, 75% smaller"])
  })

  context("when next to nothing is left", () => {
    it("never says that all of it was saved, and counts the bytes", () => {
      expect(say(made(975))).toEqual(["Now 975 bytes, 99% smaller"])
      expect(say(made(1))).toEqual(["Now 1 byte, 99% smaller"])
    })
  })

  context("when next to nothing was saved", () => {
    it("says so instead of showing 0%", () => {
      expect(say(made(1_999_000))).toEqual(["Already as small as it gets at this setting"])
      expect(say(made(1_999_000), 5_000_000)).toEqual(["Already under the limit: 2 MB"])
    })
  })

  context("when turning the picture upright made the file larger", () => {
    it("says why it was written anew", () => {
      expect(say(made(2_500_000))).toEqual(["Turned upright, now 2.5 MB"])
    })
  })

  context("when the file was slightly damaged", () => {
    it("says that it was written anew, also when it got larger", () => {
      const mended = "It was slightly damaged, so it was written anew: "
      expect(say(made(500_000, { mended: true }))).toEqual([
        "Now 500 kB, 75% smaller",
        `${mended}500 kB`,
      ])
      expect(say(made(2_500_000, { mended: true }))).toEqual([`${mended}2.5 MB`])
    })
  })

  context("when colors were lost", () => {
    it("says so below the size", () => {
      expect(say(made(500_000, { loss: "colors" }))).toEqual([
        "Now 500 kB, 75% smaller",
        "Its strongest colors are weaker",
      ])
      expect(say(made(3_000_000, { loss: "hdr", fits: false }), 100_000)).toEqual([
        "Couldn't get under the limit. This is the smallest: 3 MB",
        "It may look duller",
      ])
    })
  })

  context("when the image had to lose pixels", () => {
    it("says how many are left", () => {
      expect(say(made(190_000, { width: 1200, height: 900 }), 200_000)).toEqual([
        "Now 190 kB, 91% smaller",
        "1200 × 900 pixels, to fit the limit",
      ])
    })
  })

  context("when the limit couldn't be met", () => {
    it("says how close it got", () => {
      const [line] = say(made(1500, { fits: false }), 1000)
      expect(line).toBe("Couldn't get under the limit. This is the smallest: 1.5 kB")
    })
  })

  context("when a PNG still has every pixel", () => {
    const png = { ...words, exact: "Every pixel is kept", crowded: "Too large for fewer colors" }
    const sayPng = (result: Partial<Compressed>, strength: Strength, size = 1_000_000) =>
      report(before, made(size, { format: "png", kept: true, ...result }), { strength }, png, "en")

    it("says so, where the file got smaller", () => {
      const small = { width: 400, height: 300 }
      expect(sayPng(small, "light")).toContain("Every pixel is kept")
      expect(sayPng({ ...small, kept: false }, "light")).not.toContain("Every pixel is kept")
      expect(sayPng(small, "light", before.size)).toEqual([words.same])
    })

    it("says why, where it is too large to get fewer colors", () => {
      const large = { width: 5000, height: 4000 }
      expect(sayPng(large, "strong")).toContain("Too large for fewer colors")
      expect(sayPng(large, "strong", before.size)).toEqual([words.same, png.crowded])
      expect(sayPng(large, "light")).not.toContain("Too large for fewer colors")
    })
  })
})
