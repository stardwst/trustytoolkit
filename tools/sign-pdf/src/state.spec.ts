import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Art } from "./art.ts"
import {
  hiddenAmong,
  initial,
  nameOfResult,
  numberOf,
  pagesWith,
  reduce,
  type Action,
  type Mark,
  type State,
} from "./state.ts"
import type { Viewer } from "./viewer.ts"

const file = new File(["a"], "a.pdf")
const other = new File(["b"], "b.pdf")
const box = { left: 0, top: 0, width: 10, height: 5 }
const art: Art = { paths: [], box }
const viewer: Viewer = {
  pages: 3,
  sheet: () => Promise.reject(new Error("Not needed here.")),
  known: () => undefined,
  draw: () => Promise.resolve(),
  close: () => {},
}

const mark = (id: number, more: Partial<Mark> = {}): Mark => ({
  id,
  kind: "signature",
  page: 0,
  art,
  box,
  covers: [],
  ...more,
})

const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const opened: Action[] = [
  { type: "chosen", file },
  { type: "opened", file, viewer, warnings: [], covers: [] },
]
const placed = (id: number): Action => ({ type: "placed", mark: mark(id) })
const done: Action = { type: "went", outcome: { step: "done", url: "blob:1" } }

describe("a file", () => {
  context("when the tool's own code can't be loaded", () => {
    it("stays, until another is chosen", () => {
      const stalled = after({ type: "chosen", file }, { type: "stalled", file })
      expect(stalled).toMatchObject({ paper: { file }, stalled: true })
      expect(reduce(stalled, { type: "chosen", file: other }).stalled).toBeUndefined()
      expect(reduce(stalled, { type: "stalled", file: other })).toBe(stalled)
    })
  })

  context("when it is replaced by another", () => {
    const replaced = after(
      ...opened,
      { type: "made", signature: art },
      placed(1),
      { type: "turned", page: 2 },
      { type: "chosen", file: other },
    )

    it("takes along what was placed on it", () => {
      expect(replaced.marks).toEqual([])
      expect(replaced.page).toBe(0)
    })

    it("leaves the signature, to use it again", () => {
      expect(replaced.signature).toBe(art)
    })

    it("ignores what is still found out about the first one", () => {
      expect(reduce(replaced, { type: "refused", file, problem: "damaged" })).toBe(replaced)
      expect(reduce(replaced, { type: "opened", file, viewer, warnings: [], covers: [] })).toBe(
        replaced,
      )
    })
  })

  context("when it can't be signed", () => {
    it("goes, and the reason stays until the next one", () => {
      const refused = after({ type: "chosen", file }, { type: "refused", file, problem: "form" })
      expect(refused.paper).toBeUndefined()
      expect(refused.refusal).toEqual({ file: "a.pdf", problem: "form" })
      expect(reduce(refused, { type: "chosen", file: other }).refusal).toBeUndefined()
    })
  })
})

describe("a result", () => {
  const signed = [...opened, placed(1), { type: "started" }, done] satisfies Action[]

  it("is there once signing is done", () => {
    expect(after(...signed).outcome.step).toBe("done")
  })

  it.each<Action>([
    placed(2),
    { type: "changed", id: 1, change: { box: { ...box, left: 5 } } },
    { type: "removed", id: 1 },
    { type: "chosen", file: other },
  ])("is outdated once something is $type", (action) => {
    expect(after(...signed, action).outcome.step).toBe("idle")
  })

  it("stays while a person only looks around", () => {
    const state = after(...signed, { type: "selected", id: 1 }, { type: "turned", page: 1 })
    expect(state.outcome.step).toBe("done")
  })

  context("when something changes while signing", () => {
    it("ignores what still comes from it", () => {
      expect(after(...opened, placed(1), { type: "started" }, placed(2), done).outcome.step).toBe(
        "idle",
      )
    })
  })
})

describe("marks", () => {
  it("are selected when they are placed, and not once they are gone", () => {
    expect(after(...opened, placed(1)).selected).toBe(1)
    expect(after(...opened, placed(1), { type: "removed", id: 1 }).selected).toBeUndefined()
  })

  it("are counted by kind", () => {
    const marks = [mark(1), mark(2, { kind: "date" }), mark(3)]
    expect(marks.map((one) => numberOf(marks, one))).toEqual([1, 1, 2])
  })

  it("know their pages, in order", () => {
    expect(pagesWith([mark(1, { page: 4 }), mark(2), mark(3, { page: 4 })])).toEqual([0, 4])
  })
})

describe("what is hidden", () => {
  it("names the marks that something lies on top of", () => {
    const cover = { left: box.left + box.width - 1, top: box.top, width: 10, height: 10 }
    const clear = { ...cover, left: box.left + box.width }
    const marks = [mark(1, { covers: [cover] }), mark(2, { covers: [clear] }), mark(3)]
    expect(hiddenAmong(marks).map(({ id }) => id)).toEqual([1])
  })
})

describe("the signed file's name", () => {
  it("says what it is", () => {
    expect(nameOfResult("Lease.PDF")).toBe("Lease-signed.pdf")
    expect(nameOfResult("scan")).toBe("scan-signed.pdf")
  })
})
