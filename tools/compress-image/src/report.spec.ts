import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Compressed } from "./compress.ts"
import { report } from "./report.ts"
import tool from "./tool.ts"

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
  report(
    before,
    result,
    limit === undefined ? { strength: "balanced" } : { limit },
    tool.messages.en,
    "en",
  )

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

  context("when the file was damaged and got larger", () => {
    it("says that, and nothing about turning it", () => {
      expect(say(made(2_500_000, { renewed: true }))).toEqual([
        "The file was damaged, so the picture was saved anew. Now 2.5 MB",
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
})
