import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import {
  arranged,
  effectsOf,
  initial,
  isLooking,
  orderOf,
  priceOf,
  reduce,
  timeFor,
  type Action,
  type Known,
  type State,
} from "./state.ts"

const file = (name: string) => new File(["pixels"], name)
const [one, two, three] = [file("one.png"), file("two.png"), file("three.png")]
const known = (changed: Partial<Known> = {}): Known => ({
  width: 400,
  height: 300,
  clear: false,
  adjusted: false,
  url: "blob:a",
  ...changed,
})
const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const looked = (picture: File, changed?: Partial<Known>): Action => ({
  type: "looked",
  file: picture,
  answer: known(changed),
})
const listed = (...files: File[]): Action => ({ type: "listed", files })
const both = [listed(one, two), looked(one), looked(two)]

describe("New pictures", () => {
  it("come after the others, by name, with numbers in their order", () => {
    const [ten, nine] = [file("shot-10.png"), file("Shot-9.png")]
    expect(arranged([two, one], [two, one, ten, nine])).toEqual([two, one, nine, ten])
  })

  it("leave an order alone that a person has made", () => {
    expect(arranged([one, two], [two, one])).toEqual([two, one])
  })
})

describe("The list", () => {
  context("when a file can't be used", () => {
    it("names it, and goes on with the others", () => {
      const state = after(listed(one, two), {
        type: "looked",
        file: one,
        answer: { problem: "damaged" },
      })
      expect(state.files).toEqual([two])
      expect(state.refusals).toEqual([{ file: "one.png", problem: "damaged" }])
      expect(isLooking(state)).toBe(true)
    })
  })

  context("when files are turned away for their names", () => {
    it("knows whether they are HEIC photos", () => {
      const heic = (...names: string[]) => after({ type: "rejected", files: names.map(file) }).heic
      expect(heic("a.heic", "b.HEIF")).toBe("all")
      expect(heic("a.heic", "b.txt")).toBe("some")
      expect(heic("b.txt")).toBe("none")
    })
  })

  context("when a file was removed before the answer came", () => {
    it("forgets the answer", () => {
      expect(after(listed(one), listed(), looked(one)).known.size).toBe(0)
    })
  })
})

describe("What to make", () => {
  it("is unknown while files are being looked at", () => {
    expect(orderOf(after(listed(one, two), looked(one)))).toBeUndefined()
  })

  it("needs two pictures", () => {
    expect(orderOf(after(listed(one), looked(one)))).toEqual({ lack: "pictures" })
  })

  it("has the pictures with the same time for all", () => {
    expect(orderOf(after(...both))).toEqual({
      files: [one, two],
      times: [50, 50],
      plays: 0,
      size: { width: 400, height: 300 },
      fitting: "fit",
      background: "#ffffff",
      mixed: false,
    })
  })

  context("when each picture has a time of its own", () => {
    const own = after(
      ...both,
      { type: "timed", file: two, time: "2" },
      { type: "set", settings: { timing: "own" } },
    )

    it("takes that, and the one for all where there is none", () => {
      expect(orderOf(own)).toMatchObject({ times: [50, 200] })
      expect(timeFor(own, one)).toBe("0.5")
    })

    it("keeps each time with its picture when they change places", () => {
      expect(orderOf(reduce(own, listed(two, one)))).toMatchObject({ times: [200, 50] })
    })

    it("needs all of them to be times", () => {
      const wrong = reduce(own, { type: "timed", file: one, time: "0.01" })
      expect(orderOf(wrong)).toEqual({ lack: "fields" })
      expect(orderOf(reduce(wrong, { type: "set", settings: { timing: "same" } }))).toMatchObject({
        times: [50, 50],
      })
    })
  })

  context("when it would be too much", () => {
    it("says which size would work", () => {
      const settings = { locked: false, sides: { width: "4000", height: "4000" } }
      expect(orderOf(after(...both, { type: "set", settings }))).toEqual({
        lack: { limit: { width: 2880, height: 2880 } },
      })
    })
  })

  context("when the background is left out", () => {
    it("has none", () => {
      const clear = after(...both, { type: "set", settings: { background: "clear" } })
      expect(orderOf(clear)).toMatchObject({ background: undefined })
    })
  })
})

describe("What the settings do", () => {
  it("is nothing for solid pictures of one shape", () => {
    expect(effectsOf(after(...both))).toEqual({
      shaped: false,
      open: false,
      enlarged: false,
      adjusted: false,
    })
  })

  it("leaves space beside a picture of another shape, unless it is filled", () => {
    const state = after(listed(one, two), looked(one), looked(two, { width: 900, height: 900 }))
    expect(effectsOf(state)).toMatchObject({ shaped: true, open: true, enlarged: false })
    const filled = reduce(state, { type: "set", settings: { fitting: "fill" } })
    expect(effectsOf(filled)).toMatchObject({ shaped: true, open: false })
  })

  it("tells when a picture gets larger, or lets something show through", () => {
    const state = after(
      listed(one, two),
      looked(one),
      looked(two, { width: 200, height: 150, clear: true }),
    )
    expect(effectsOf(state)).toMatchObject({ enlarged: true, open: true, shaped: false })
  })
})

describe("The work", () => {
  const working = after(...both, { type: "started" })
  const done = { step: "done", result: { url: "a", still: "b", bytes: 3 } } as const

  it("reports back while it goes on", () => {
    expect(reduce(working, { type: "went", outcome: done }).outcome).toEqual(done)
  })

  it("is over with any change, and says nothing afterwards", () => {
    const changes: Action[] = [
      listed(three, one, two),
      { type: "set", settings: { mixed: true } },
      { type: "timed", file: one, time: "1" },
      { type: "stopped" },
    ]
    for (const change of changes) {
      const state = reduce(working, change)
      expect(state.outcome.step).toBe("idle")
      expect(reduce(state, { type: "went", outcome: done }).outcome.step).toBe("idle")
    }
  })
})

describe("The price of mixed dots", () => {
  it("is given in percent, and left out if it is next to nothing", () => {
    expect(priceOf({ plain: 1000, mixed: 1250, exact: true })).toBe(25)
    expect(priceOf({ plain: 1000, mixed: 900, exact: true })).toBe(-10)
    expect(priceOf({ plain: 1000, mixed: 1012, exact: true })).toBe(0)
  })
})
