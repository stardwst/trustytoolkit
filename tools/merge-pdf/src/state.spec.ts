import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Check } from "./pdf.ts"
import {
  canMerge,
  initial,
  isChecking,
  lossesOf,
  reduce,
  type Action,
  type State,
} from "./state.ts"

const a = new File(["a"], "a.pdf")
const b = new File(["b"], "b.pdf")
const sound: Check = { losses: [] }

const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const listed = (...files: File[]): Action => ({ type: "listed", files })
const checked = (file: File, check: Check = sound): Action => ({
  type: "checked",
  file,
  check,
})
const ready = [listed(a, b), checked(a), checked(b)]
const done: Action = { type: "went", outcome: { step: "done", url: "blob:1" } }

describe("merging", () => {
  it("takes two files that have been checked", () => {
    expect(canMerge(after(listed(a), checked(a)))).toBe(false)
    expect(canMerge(after(listed(a, b), checked(a)))).toBe(false)
    expect(canMerge(after(...ready))).toBe(true)
  })

  context("when the list changes after a merge", () => {
    it("takes the outdated result away", () => {
      const merged = after(...ready, { type: "started" }, done)
      expect(merged.outcome.step).toBe("done")
      expect(reduce(merged, listed(b, a)).outcome).toEqual({ step: "idle" })
    })
  })

  context("when the list changes during a merge", () => {
    it("ignores what still comes from it", () => {
      expect(after(...ready, { type: "started" }, listed(b, a), done).outcome.step).toBe("idle")
    })
  })
})

describe("a check", () => {
  context("when the tool's own code can't be loaded", () => {
    const stalled = after(listed(a, b), checked(a), { type: "stalled", file: b })

    it("keeps the files, but doesn't merge them", () => {
      expect(stalled).toMatchObject({ files: [a, b], refusals: [], stalled: true })
      expect(isChecking(stalled)).toBe(false)
      expect(canMerge(stalled)).toBe(false)
    })

    it("starts again if asked to, or if files are added", () => {
      expect(isChecking(reduce(stalled, { type: "retried" }))).toBe(true)
      expect(isChecking(reduce(stalled, listed(a, b, new File(["c"], "c.pdf"))))).toBe(true)
    })

    it("has nothing to wait for once those files are gone", () => {
      expect(reduce(stalled, listed(a)).stalled).toBe(false)
      expect(reduce(stalled, listed(b)).stalled).toBe(true)
    })
  })

  context("when it finds a problem", () => {
    const refused = after(listed(a, b), checked(b), {
      type: "checked",
      file: a,
      check: { problem: "password" },
    })

    it("takes the file off the list, says why, and keeps the others", () => {
      expect(refused.files).toEqual([b])
      expect(refused.refusals).toEqual([{ file: "a.pdf", problem: "password" }])
      expect(isChecking(refused)).toBe(false)
    })

    it("stops saying so once other files are added", () => {
      expect(reduce(refused, listed()).refusals).toHaveLength(1)
      expect(reduce(refused, listed(b, new File(["c"], "c.pdf"))).refusals).toEqual([])
    })
  })

  context("when its file was removed in the meantime", () => {
    it("changes nothing", () => {
      const state = after(listed(a, b), listed(b))
      expect(reduce(state, { type: "checked", file: a, check: { problem: "damaged" } })).toBe(state)
    })
  })
})

describe("a loss", () => {
  it("is named once, while a file that has it is in the list", () => {
    const signed: Check = { losses: ["signature"] }
    const state = after(listed(a, b), checked(a, signed), checked(b, signed))
    expect(lossesOf(state)).toEqual(["signature"])
    expect(lossesOf(reduce(state, listed(b)))).toEqual(["signature"])
    expect(lossesOf(reduce(state, listed()))).toEqual([])
  })
})
