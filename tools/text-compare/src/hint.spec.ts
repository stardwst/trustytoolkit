import { describe, expect, it } from "@trustytoolkit/utils/test"

import { sentenceOf } from "./hint.ts"
import { hintOf } from "./looks.ts"
import tool from "./tool.ts"

const say = (first: string, second: string) =>
  sentenceOf(hintOf(first, second), "en", tool.messages.en)

describe("sentenceOf", () => {
  it.each([
    ["a space", "a b", "a\u00A0b", "space (U+0020)", "no-break space (U+00A0)"],
    ["nothing", "ab", "a\u200Bb", "nothing", "zero-width space (U+200B)"],
    ["several", "\ta", "    a", "tab (U+0009)", "4 × space (U+0020)"],
    ["letters", "\u0430", "a", "Cyrillic \u0430 (U+0430)", "Latin a (U+0061)"],
    ["marks", "e\u0323", "e", "\u25CC\u0323 (U+0323)", "nothing"],
    [
      "a joined letter",
      "é",
      "e\u0301",
      "Latin é (U+00E9)",
      "Latin e (U+0065) and combining acute accent (U+0301)",
    ],
    [
      "how many more there are",
      "\t \u00A0\t \u00A0\t ",
      "",
      "tab (U+0009), space (U+0020), no-break space (U+00A0), tab (U+0009), space (U+0020), no-break space (U+00A0), and 2 more",
      "nothing",
    ],
    ["what has no name", "\uE000", "", "U+E000", "nothing"],
  ])("names %s", (_, first, second, before, after) => {
    expect(say(first, second)).toBe(
      `Hard to see: ${before} in the first text, ${after} in the second.`,
    )
  })
})
