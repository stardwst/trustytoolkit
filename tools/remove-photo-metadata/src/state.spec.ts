import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Report } from "./photo.ts"
import { finished, initial, reduce, unseen, waiting, type Action } from "./state.ts"
import type { Result } from "./worker.ts"

const a = new File(["a"], "a.jpg")
const b = new File(["b"], "b.jpg")
const report: Report = { format: "jpeg", found: [] }
const result: Result = {
  format: "jpeg",
  blob: new Blob(["x"]),
  removed: [],
  kept: { turned: false, colors: false, resolution: false, cropped: false, veiled: false },
}

const after = (...actions: Action[]) => actions.reduce(reduce, initial)
const listed = (...files: File[]): Action => ({ type: "listed", files })
const looked = (file: File): Action => ({ type: "looked", file, report })
const cleaned = (file: File): Action => ({ type: "cleaned", file, result })
const begun: Action[] = [listed(a, b), looked(a), looked(b), { type: "started" }]

describe("the photos on the list", () => {
  it("are finished once each of them has an answer", () => {
    expect(finished(after(...begun, cleaned(a), { type: "finished" }))).toEqual([])
    const done = after(...begun, cleaned(a), cleaned(b), { type: "finished" })
    expect(finished(done).map(({ file }) => file)).toEqual([a, b])
    expect(waiting(done)).toEqual([])
  })

  context("when one can't be used", () => {
    it("names it and keeps the others", () => {
      const problem = { type: "looked", file: a, report: { problem: "format" } } as const
      const state = after(listed(a, b), problem, looked(b))
      expect(state.files).toEqual([b])
      expect(state.refused).toEqual([{ file: "a.jpg", problem: "format" }])
      expect(unseen(state)).toEqual([])
    })
  })

  context("when one is removed", () => {
    const state = after(...begun, cleaned(a), cleaned(b), { type: "finished" }, listed(b))

    it("keeps what is done for the others", () => {
      expect(finished(state).map(({ file }) => file)).toEqual([b])
    })

    it("doesn't take late news of it", () => {
      expect(reduce(reduce(state, looked(a)), cleaned(a))).toEqual(state)
    })
  })

  context("when one is added after the work is done", () => {
    it("has nothing to download until that one is clean too", () => {
      const c = new File(["c"], "c.jpg")
      const done = after(...begun, cleaned(a), cleaned(b), { type: "finished" })
      const state = reduce(done, listed(a, b, c))
      expect(finished(state)).toEqual([])
      expect(waiting(state)).toEqual([c])
    })
  })

  context("when one fails", () => {
    it("gets another try, and the others are ready", () => {
      const failure = { type: "cleaned", file: a, result: { problem: "lost" } } as const
      const state = after(...begun, failure, cleaned(b), { type: "finished" })
      expect(finished(state).map(({ file }) => file)).toEqual([b])
      expect(waiting(state)).toEqual([a])
      expect(reduce(state, { type: "started" }).results.has(a)).toBe(false)
    })
  })

  context("when the tool itself doesn't load", () => {
    it("waits for another try", () => {
      const state = after(listed(a), { type: "stalled" })
      expect(state.stalled).toBe(true)
      expect(reduce(state, { type: "retried" }).stalled).toBe(false)
    })
  })
})
