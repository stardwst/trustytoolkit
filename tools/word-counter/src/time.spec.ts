import { describe, expect, it } from "@trustytoolkit/utils/test"

import { duration } from "./time.ts"

describe("duration", () => {
  it.each([
    [0, "0 sec"],
    [100, "1 min"],
    [75, "45 sec"],
    [220, "2 min 12 sec"],
    [5990, "59 min 54 sec"],
    [5999, "59 min 59 sec"],
    [6000, "1 hr"],
    [6500, "1 hr 5 min"],
    [1_234_567, "205 hr 46 min"],
  ])("turns %d words into %s", (words, text) => {
    expect(duration(words, 100, "en")).toBe(text)
  })

  it("writes them the page's way", () => {
    expect(duration(220, 100, "de")).toBe("2 Min., 12 Sek.")
  })
})
