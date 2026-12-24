import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Check } from "../document/document.ts"
import { baseOf, initial, reduce, type Action, type Session } from "./session.ts"

const a = new File(["a"], "a.pdf")
const b = new File(["b"], "b.pdf")
const about: Check = { pages: 3, signed: false, rights: false, attachments: false }

const after = (...actions: Action[]): Session => actions.reduce(reduce, initial)
const picked = (file?: File): Action => ({ type: "picked", file })
const checked = (file: File, check: Check = about): Action => ({ type: "checked", file, check })
const done: Action = {
  type: "went",
  outcome: { step: "done", made: { url: "blob:1", name: "new.pdf" } },
}

describe("a file", () => {
  context("when it can't be used", () => {
    it("is taken away, with the reason", () => {
      const session = after(picked(a), checked(a, { problem: "password" }))
      expect(session.file).toBeUndefined()
      expect(session.refusal).toEqual({ file: "a.pdf", problem: "password" })
      expect(reduce(session, picked(b)).refusal).toBeUndefined()
    })
  })

  context("when the tool's own code can't be loaded", () => {
    const stalled = after(picked(a), { type: "stalled", file: a })

    it("stays, and can be checked again", () => {
      expect(stalled).toMatchObject({ file: a, stalled: true })
      expect(reduce(stalled, { type: "retried" }).stalled).toBe(false)
    })

    it("says nothing about a file that is picked next", () => {
      const next = reduce(stalled, picked(b))
      expect(next.stalled).toBeFalsy()
      expect(reduce(next, { type: "stalled", file: a })).toBe(next)
    })
  })

  context("when another was picked before its check was done", () => {
    it("doesn't come back", () => {
      const session = after(picked(a), picked(b))
      expect(reduce(session, checked(a))).toBe(session)
    })
  })
})

describe("a result", () => {
  const ready = [picked(a), checked(a), { type: "started" } as const]

  context("when the person changes something", () => {
    it("is taken away, as it is outdated", () => {
      expect(after(...ready, done).outcome.step).toBe("done")
      expect(after(...ready, done, { type: "changed" }).outcome.step).toBe("idle")
    })

    it("isn't there later either, if the work was still going on", () => {
      expect(after(...ready, { type: "changed" }, done).outcome.step).toBe("idle")
    })
  })

  context("when another file is picked", () => {
    it("is taken away", () => {
      expect(after(...ready, done, picked(b))).toEqual({ file: b, outcome: { step: "idle" } })
    })
  })
})

describe("the name of a result", () => {
  it("comes from the file's name without its ending", () => {
    expect(baseOf("contract.v2.PDF")).toBe("contract.v2")
    expect(baseOf(".pdf")).toBe("document")
  })
})
