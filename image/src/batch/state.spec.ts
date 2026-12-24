import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Made } from "./protocol.ts"
import {
  downloadsOf,
  initial,
  isChecking,
  isFinished,
  reduce,
  waiting,
  type Action,
  type Failed,
  type State,
} from "./state.ts"

const a = new File(["a"], "a.jpg")
const b = new File(["b"], "b.jpg")
const info = { format: "jpeg", lossless: false, palette: false, width: 4, height: 3 } as const
const result: Made = { format: "jpeg", width: 4, height: 3, blob: new Blob(["x"]) }

const after = (...actions: Action<Made>[]): State<Made> =>
  actions.reduce<State<Made>>(reduce, initial)
const listed = (...files: File[]): Action<Made> => ({ type: "listed", files })
const checked = (file: File): Action<Made> => ({ type: "checked", file, check: info })
const made = (file: File, what: Made | Failed = result): Action<Made> => ({
  type: "made",
  file,
  result: what,
})
const begun = [listed(a, b), checked(a), checked(b), { type: "started" }] as const
const done = [...begun, made(a), made(b), { type: "finished" }] as const

describe("a batch", () => {
  it("is finished once every file has a result", () => {
    expect(isFinished(after(...begun, made(a)))).toBe(false)
    expect(isFinished(after(...done))).toBe(true)
  })

  it("gives no two new images the same name", () => {
    const same = [new File(["1"], "a.jpg"), new File(["22"], "a.jpeg"), new File(["3"], "b.jpg")]
    const start = [listed(...same), ...same.map(checked), { type: "started" } as const]
    const names = (state: State<Made>) =>
      [...downloadsOf(state, ({ name }) => name.replace(/\..*/, "-new.jpg")).values()].map(
        ({ name }) => name,
      )
    const [first, second, third] = same as [File, File, File]
    // The name of the first stays the same while the others are made.
    expect(names(after(...start, made(first)))).toEqual(["a-new.jpg"])
    const all = after(...start, made(first), made(second), made(third), { type: "finished" })
    expect(names(all)).toEqual(["a-new.jpg", "a-new (2).jpg", "b-new.jpg"])
  })

  context("when a file fails", () => {
    const state = after(...begun, made(a, { failed: "device" }), made(b), { type: "finished" })

    it("still gives the others, and tries that one again", () => {
      expect(isFinished(state)).toBe(true)
      expect([...downloadsOf(state, ({ name }) => name).keys()]).toEqual([b])
      expect(waiting(state)).toEqual([a])
      expect(reduce(state, { type: "started" }).results.has(a)).toBe(false)
    })
  })

  context("when the tool's own code can't be loaded", () => {
    const stalled = after(listed(a, b), checked(a), { type: "stalled", file: b })

    it("keeps the files, and isn't checking them anymore", () => {
      expect(stalled).toMatchObject({ files: [a, b], refusals: [], stalled: true })
      expect(isChecking(stalled)).toBe(false)
    })

    it("checks them again if asked to, or if files are added", () => {
      expect(isChecking(reduce(stalled, { type: "retried" }))).toBe(true)
      expect(isChecking(reduce(stalled, listed(a, b, new File(["c"], "c.jpg"))))).toBe(true)
    })

    it("has nothing to wait for once those files are gone", () => {
      expect(reduce(stalled, listed(a)).stalled).toBe(false)
      expect(reduce(stalled, listed(b)).stalled).toBe(true)
    })
  })

  context("when a setting changes", () => {
    it("takes the outdated results away, and ignores what still comes", () => {
      expect(after(...done, { type: "changed" }).results.size).toBe(0)
      expect(after(...begun, { type: "changed" }, made(a)).results.size).toBe(0)
    })
  })

  context("when the list changes", () => {
    it("keeps the results of the files that stay", () => {
      const c = new File(["c"], "c.jpg")
      const state = after(...done, listed(b, c), checked(c))
      expect([...state.results.keys()]).toEqual([b])
      expect(waiting(state)).toEqual([c])
      expect(isFinished(state)).toBe(false)
    })
  })

  context("when a check finds a problem", () => {
    it("takes the file off the list, says why, and keeps the others", () => {
      const refused = { type: "checked", file: a, check: { problem: "animated" } } as const
      const state = after(listed(a, b), checked(b), refused)
      expect(state.files).toEqual([b])
      expect(state.refusals).toEqual([{ file: "a.jpg", problem: "animated" }])
      expect(isChecking(state)).toBe(false)
    })

    it("remembers which other kind of picture it is", () => {
      const other = { problem: "format", found: "heic" } as const
      const { refusals } = after(listed(a), { type: "checked", file: a, check: other })
      expect(refusals).toEqual([{ file: "a.jpg", ...other }])
    })
  })
})
