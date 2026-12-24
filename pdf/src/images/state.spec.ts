import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Settings } from "./settings.ts"
import { initial, isChecking, reduce, type Action, type State } from "./state.ts"

const a = new File(["a"], "a.pdf")
const b = new File(["b"], "b.pdf")

const large: Settings = { quality: "high", background: "transparent" }

const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const picked = (file?: File): Action => ({ type: "picked", file })
const checked = (file: File): Action => ({ type: "checked", file, check: { pages: 3 } })
const done: Action = {
  type: "went",
  outcome: { step: "done", pages: [{ image: "blob:1", thumbnail: "blob:2" }], reduced: false },
}
const started = [picked(a), checked(a), { type: "started" }] satisfies Action[]

describe("a file", () => {
  it("is checked before it can be converted", () => {
    expect(isChecking(initial)).toBe(false)
    expect(isChecking(after(picked(a)))).toBe(true)
    expect(after(picked(a), checked(a))).toMatchObject({ file: a, pages: 3 })
  })

  context("when it can't be used", () => {
    const refused = after(picked(a), { type: "checked", file: a, check: { problem: "password" } })

    it("goes, and the reason stays", () => {
      expect(refused.file).toBeUndefined()
      expect(refused.refusal).toEqual({ file: "a.pdf", problem: "password" })
    })

    it("is old news once another is picked", () => {
      expect(reduce(refused, picked(b)).refusal).toBeUndefined()
    })
  })

  context("when the tool's own code doesn't come", () => {
    const stalled = after(picked(a), { type: "stalled", file: a })

    it("stays, and can be checked again", () => {
      expect(stalled).toMatchObject({ file: a, pages: undefined, refusal: undefined })
      expect(isChecking(stalled)).toBe(false)
      expect(isChecking(reduce(stalled, { type: "retried" }))).toBe(true)
      expect(reduce(stalled, picked(b))).toMatchObject({ file: b, stalled: false })
    })
  })

  context("when another took its place during the check", () => {
    it("changes nothing", () => {
      const state = after(picked(a), picked(b))
      expect(reduce(state, checked(a))).toBe(state)
    })
  })
})

describe("the images", () => {
  context("when the file or a setting changes afterwards", () => {
    it("are taken away, and the picked settings stay", () => {
      const high = after(...started, done, { type: "set", settings: large })
      expect(high).toMatchObject({ outcome: { step: "idle" }, settings: large, pages: 3 })
      expect(reduce(high, picked(b))).toMatchObject({ file: b, settings: large, pages: undefined })
      expect(after(...started, done, picked()).outcome).toEqual({ step: "idle" })
    })
  })

  context("when something changes in the meantime", () => {
    it("don't come from the conversion that has ended", () => {
      expect(after(...started, { type: "set", settings: large }, done).outcome.step).toBe("idle")
      expect(after(...started, picked(b), done).outcome.step).toBe("idle")
    })
  })
})
