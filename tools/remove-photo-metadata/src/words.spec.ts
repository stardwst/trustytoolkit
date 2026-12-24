import type { Kept } from "@trustytoolkit/image/clean/split"
import { describe, expect, it } from "@trustytoolkit/utils/test"

import type { Finding } from "./findings.ts"
import tool from "./tool.ts"
import { leftOf, linesOf } from "./words.ts"

const words = tool.messages.en
const say = (...findings: Finding[]) => linesOf(findings, words, "en")

describe("what was found", () => {
  it("is said in a line for each kind, with what it says or only that it is there", () => {
    expect(
      say(
        { type: "location", values: ["52.5000, 21.2500"] },
        { type: "serial", values: [] },
        { type: "person", values: ["Ann Lee", "Lee Photos"] },
      ),
    ).toEqual([
      "Location: 52.5000, 21.2500",
      "Serial number: yes",
      "Name or copyright: Ann Lee, Lee Photos",
    ])
  })

  it("shows the time as the camera noted it, wherever the page is opened", () => {
    const [line] = say({ type: "date", values: ["2024-05-03T14:05:00Z"] })
    expect(line).toMatch(/^Date and time: May 3, 2024 at 2:05\sPM$/)
  })

  it("doubts a place that many files have instead of none", () => {
    expect(say({ type: "location", values: ["0.0000, 0.0000"] })).toEqual([
      "Location: 0.0000, 0.0000 (usually an empty value)",
    ])
  })
})

const kept = (own: Partial<Kept>): Kept => ({
  turned: false,
  colors: false,
  resolution: false,
  cropped: false,
  veiled: false,
  ...own,
})

describe("what is left", () => {
  it("is always said", () => {
    const left = (own: Partial<Kept>) => leftOf(kept(own), words, "en")
    expect(left({})).toBe("Left in the file: only the picture.")
    expect(left({ turned: true })).toBe("Left in the file: the picture and which way up it is.")
    expect(left({ turned: true, colors: true, resolution: true })).toBe(
      "Left in the file: the picture, which way up it is, its color profile, and its print resolution.",
    )
  })
})
