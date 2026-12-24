import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import {
  canConvert,
  filesWith,
  initial,
  isChecking,
  nameOf,
  reduce,
  type Action,
  type State,
} from "./state.ts"

const a = new File(["a"], "a.jpg")
const b = new File(["b"], "b.png")

const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const listed = (...files: File[]): Action => ({ type: "listed", files })
const checked = (file: File): Action => ({
  type: "checked",
  file,
  check: { thumbnail: `blob:${file.name}` },
})
const done: Action = { type: "went", outcome: { step: "done", url: "blob:1", renewed: [] } }
const finished = after(listed(a, b), checked(a), checked(b), { type: "started" }, done)

describe("creating a PDF", () => {
  it("takes one image or more, once they have been checked", () => {
    expect(canConvert(initial)).toBe(false)
    expect(canConvert(after(listed(a)))).toBe(false)
    expect(canConvert(after(listed(a), checked(a)))).toBe(true)
    expect(canConvert(after(listed(a, b), checked(a)))).toBe(false)
  })

  context("when the list or the pages change afterwards", () => {
    it("takes the outdated result away", () => {
      expect(finished.outcome.step).toBe("done")
      expect(reduce(finished, listed(b, a)).outcome).toEqual({ step: "idle" })
      const changed = reduce(finished, { type: "set", settings: { paper: "a4" } })
      expect(changed.outcome).toEqual({ step: "idle" })
      expect(changed.settings).toEqual({ paper: "a4", direction: "auto", margin: false })
    })
  })

  context("when something changes in the meantime", () => {
    it("ignores what still comes from the old one", () => {
      const started = [listed(a), checked(a), { type: "started" }] satisfies Action[]
      expect(after(...started, listed(a, b), done).outcome.step).toBe("idle")
      const set: Action = { type: "set", settings: { margin: true } }
      expect(after(...started, set, done).outcome.step).toBe("idle")
    })
  })
})

describe("a check", () => {
  context("when an image has something that its page won't show", () => {
    it("remembers it while the image is in the list", () => {
      const clear: Action = {
        type: "checked",
        file: b,
        check: { thumbnail: "blob:b", notices: ["clear"] },
      }
      const state = after(listed(a, b), checked(a), clear)
      expect(filesWith(state, "clear")).toEqual(["b.png"])
      expect(filesWith(state, "animated")).toEqual([])
      expect(filesWith(reduce(state, listed(a)), "clear")).toEqual([])
    })
  })

  context("when it finds a problem", () => {
    it("takes the image off the list, says why, and keeps the others", () => {
      const refused = after(listed(a, b), checked(b), {
        type: "checked",
        file: a,
        check: { problem: "damaged" },
      })
      expect(refused.files).toEqual([b])
      expect(refused.refusals).toEqual([{ file: "a.jpg", problem: "damaged" }])
      expect(canConvert(refused)).toBe(true)
    })
  })

  context("when its image was removed in the meantime", () => {
    it("changes nothing", () => {
      const state = after(listed(a, b), listed(b))
      expect(reduce(state, checked(a))).toBe(state)
    })
  })

  it("is made again for an image that comes back", () => {
    expect(canConvert(reduce(reduce(finished, listed(b)), listed(b, a)))).toBe(false)
  })
})

describe("a check", () => {
  context("when the tool's own code doesn't come", () => {
    const stalled = after(listed(a, b), checked(a), { type: "stalled", file: b })

    it("keeps the list, and stops waiting", () => {
      expect(stalled.files).toEqual([a, b])
      expect(stalled.refusals).toEqual([])
      expect(isChecking(stalled)).toBe(false)
      expect(canConvert(stalled)).toBe(false)
    })

    it("can be made again", () => {
      expect(isChecking(reduce(stalled, { type: "retried" }))).toBe(true)
      expect(isChecking(reduce(stalled, listed(a, b, new File(["c"], "c.jpg"))))).toBe(true)
    })

    it("is no longer awaited once the image is removed", () => {
      expect(reduce(stalled, listed(a))).toMatchObject({ stalled: false })
      expect(reduce(stalled, listed(b))).toMatchObject({ stalled: true })
    })
  })
})

describe("the PDF's name", () => {
  it("is that of a single image", () => {
    expect(nameOf([new File([], "ID card.front.JPG")])).toBe("ID card.front.pdf")
    expect(nameOf([a, b])).toBe("images.pdf")
  })
})
