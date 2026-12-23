import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import {
  initial,
  isBusy,
  isClear,
  nameOf,
  reduce,
  savingOf,
  type Action,
  type Outcome,
  type State,
} from "./state.ts"

const a = new File(["a"], "a.pdf")
const b = new File(["b"], "b.pdf")

const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const picked = (file?: File): Action => ({ type: "picked", file })
const sound = (file: File): Action => ({
  type: "ended",
  file,
  result: { type: "checked", check: { losses: [] } },
})
const compressed = (file: File): Action => ({
  type: "ended",
  file,
  result: { type: "compressed", blob: new Blob(["12"]) },
  url: "blob:1",
})
const done: Outcome = { step: "done", url: "blob:1", size: 2 }
const started: Action = { type: "started" }

describe("compressing", () => {
  it("waits for the check, then ends with a file to download", () => {
    expect(isBusy(after(picked(a)))).toBe(true)
    expect(isBusy(after(picked(a), sound(a)))).toBe(false)
    expect(after(picked(a), sound(a), started, compressed(a)).outcome).toEqual(done)
  })

  context("when another strength is chosen", () => {
    const strong: Action = { type: "chose", strength: "strong" }

    it("takes the outdated result away", () => {
      const state = after(picked(a), sound(a), started, compressed(a), strong)
      expect(state.outcome).toEqual({ step: "idle" })
      expect(state.strength).toBe("strong")
    })

    it("goes on checking the file", () => {
      expect(after(picked(a), strong).outcome).toEqual({ step: "checking" })
    })
  })

  context("when another file is picked", () => {
    it("takes the outdated result away, and ignores what still comes of the first", () => {
      expect(after(picked(a), sound(a), started, compressed(a), picked(b)).outcome.step).toBe(
        "checking",
      )
      expect(after(picked(a), started, picked(b), compressed(a)).outcome.step).toBe("checking")
    })
  })

  context("when it doesn't work out", () => {
    it("keeps the file", () => {
      for (const type of ["same", "failed", "unloaded"] as const) {
        const state = after(picked(a), sound(a), started, {
          type: "ended",
          file: a,
          result: { type },
        })
        expect(state.file).toBe(a)
        expect(state.outcome).toEqual({ step: type })
        expect(isBusy(state)).toBe(false)
      }
    })
  })
})

describe("a check", () => {
  const unloaded: Action = { type: "ended", file: a, result: { type: "unloaded" } }

  it("is still to be done when the download failed before it", () => {
    expect(after(picked(a), unloaded).checked).toBe(false)
    expect(after(picked(a), unloaded, started, sound(a)).checked).toBe(true)
    expect(after(picked(a), sound(a), picked(b)).checked).toBe(false)
  })

  it("holds compressing back when there is something to read first", () => {
    expect(isClear({ type: "checked", check: { losses: [] } })).toBe(true)
    expect(isClear({ type: "checked", check: { losses: ["signature"] } })).toBe(false)
    expect(isClear({ type: "checked", check: { problem: "damaged" } })).toBe(false)
    expect(isClear({ type: "unloaded" })).toBe(false)
  })
})

describe("a file that can't be used", () => {
  const refused = after(picked(a), {
    type: "ended",
    file: a,
    result: { type: "checked", check: { problem: "password" } },
  })

  it("is taken away, and named with the reason", () => {
    expect(refused.file).toBeUndefined()
    expect(refused.refusal).toEqual({ file: "a.pdf", problem: "password" })
  })

  it("is forgotten once another is picked", () => {
    expect(reduce(refused, picked(b)).refusal).toBeUndefined()
  })
})

describe("savingOf", () => {
  it("never claims more than was saved", () => {
    expect(savingOf(1000, 125)).toBe(87)
    expect(savingOf(100_000, 1)).toBe(99)
  })
})

describe("nameOf", () => {
  it("tells the result apart from the original", () => {
    expect(nameOf(new File([], "Report.PDF"))).toBe("Report-compressed.pdf")
    expect(nameOf(new File([], "scan"))).toBe("scan-compressed.pdf")
  })
})
