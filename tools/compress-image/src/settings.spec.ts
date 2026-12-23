import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { goalOf } from "./settings.ts"

describe("goalOf", () => {
  it("asks for a strength", () => {
    expect(goalOf({ mode: "strong", limit: "nonsense" })).toEqual({ strength: "strong" })
  })

  context("when there is a limit", () => {
    it("counts a KB as 1000 bytes", () => {
      expect(goalOf({ mode: "limit", limit: " 200 " })).toEqual({ limit: 200_000 })
    })

    it.each(["", "0", "-5", "1.5", "1e3", "200 KB", "100001"])("doesn't take %j", (limit) => {
      expect(goalOf({ mode: "limit", limit })).toBeUndefined()
    })
  })
})
