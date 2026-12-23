import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Converted, Loss } from "./protocol.ts"
import {
  currentOf,
  entriesOf,
  filesWith,
  hasDetails,
  initial,
  isConverting,
  lossesOf,
  reduce,
  type Action,
  type State,
} from "./state.ts"

const a = new File(["a"], "a.heic", { lastModified: 1 })
const b = new File(["b"], "b.heic", { lastModified: 2 })

const result = (count = 1, losses: Loss[] = []): Converted => ({
  outputs: Array.from({ length: count }, (_, index) => ({ blob: new Blob([`${index}`]) })),
  losses,
})
const after = (...actions: Action[]): State => actions.reduce(reduce, initial)
const listed = (...files: File[]): Action => ({ type: "listed", files })
const converted = (file: File, conversion: Converted = result()): Action => ({
  type: "converted",
  file,
  conversion,
})
const namesOf = (state: State): string[] =>
  [...entriesOf(state, "jpg", false).values()].flat().map(({ name }) => name)

describe("converting", () => {
  it("goes on until every file has a result", () => {
    expect(currentOf(after(listed(a, b)))).toBe(a)
    expect(currentOf(after(listed(a, b), converted(a)))).toBe(b)
    expect(isConverting(after(listed(a, b), converted(a)))).toBe(true)
    expect(isConverting(after(listed(a, b), converted(a), converted(b)))).toBe(false)
  })

  context("when a file is added later", () => {
    it("keeps the results there are", () => {
      const state = after(listed(a), converted(a), listed(a, b))
      expect(namesOf(state)).toEqual(["a.jpg"])
      expect(currentOf(state)).toBe(b)
    })
  })

  context("when a file is removed", () => {
    it("takes its result away, and ignores one that comes too late", () => {
      expect(namesOf(after(listed(a, b), converted(a), listed(b)))).toEqual([])
      const state = after(listed(a, b), listed(b))
      expect(reduce(state, converted(a))).toBe(state)
    })
  })

  context("when a file can't be converted", () => {
    const refused = after(listed(a, b), converted(b), {
      type: "converted",
      file: a,
      conversion: { problem: "damaged" },
    })

    it("takes the file off the list, says why, and keeps the others", () => {
      expect(refused.files).toEqual([b])
      expect(refused.refusals).toEqual([{ file: "a.heic", problem: "damaged" }])
      expect(namesOf(refused)).toEqual(["b.jpg"])
    })

    it("stops saying so once other files are added", () => {
      expect(reduce(refused, listed()).refusals).toHaveLength(1)
      expect(reduce(refused, listed(b, new File(["c"], "c.heic"))).refusals).toEqual([])
    })
  })
})

describe("the ZIP", () => {
  context("when the list changes while it is made", () => {
    it("isn't made anymore", () => {
      const packing = after(listed(a), converted(a), { type: "zip", step: "packing" })
      expect(packing.zip).toBe("packing")
      expect(reduce(packing, listed(a, b)).zip).toBe("idle")
    })
  })
})

describe("the results", () => {
  it("are called like their files", () => {
    expect(namesOf(after(listed(a), converted(a)))).toEqual(["a.jpg"])
  })

  context("when they are dated", () => {
    const detailed: Converted = {
      outputs: [{ blob: new Blob(["bare"]), detailed: new Blob(["detailed"]) }],
      losses: [],
    }
    const taken = new Date(2019, 4, 4).getTime()
    const photo = new File(["p"], "p.heic", { lastModified: taken })
    const dates = (file: File, keep: boolean, conversion = detailed) =>
      [...entriesOf(after(listed(file), converted(file, conversion)), "jpg", keep).values()]
        .flat()
        .map(({ modified }) => modified)

    it("don't give away their file's date, unless the details are kept", () => {
      expect(dates(photo, false)).toEqual([undefined])
      expect(dates(photo, true)).toEqual([taken])
      expect(dates(photo, true, result())).toEqual([undefined])
    })

    it("leave out a date that a ZIP can't say", () => {
      const old = new File(["o"], "o.heic", { lastModified: 0 })
      expect(dates(old, true)).toEqual([undefined])
    })
  })

  it("know which files are missing something", () => {
    const state = after(listed(a, b), converted(a), converted(b, result(1, ["unkept"])))
    expect(filesWith(state, "unkept")).toEqual(["b.heic"])
  })

  it("only lose the last ending", () => {
    const files = ["my.photo.HEIC", "photo", ".heic"].map((name) => new File([name], name))
    const state = after(listed(...files), ...files.map((file) => converted(file)))
    expect(namesOf(state)).toEqual(["my.photo.jpg", "photo.jpg", ".heic.jpg"])
  })

  context("when a file holds several pictures", () => {
    it("numbers them", () => {
      expect(namesOf(after(listed(a), converted(a, result(2))))).toEqual(["a-1.jpg", "a-2.jpg"])
    })
  })

  context("when two would have the same name", () => {
    it("tells them apart, as they may go to the same folder", () => {
      const files = ["a.heic", "A.heif", "a.hif"].map((name) => new File([name], name))
      const state = after(listed(...files), ...files.map((file) => converted(file)))
      expect(namesOf(state)).toEqual(["a.jpg", "A (2).jpg", "a (3).jpg"])
    })
  })

  context("when somebody wants the details", () => {
    it("gives the results that have them, and the others as they are", async () => {
      const detailed: Converted = {
        outputs: [{ blob: new Blob(["bare"]), detailed: new Blob(["detailed"]) }],
        losses: [],
      }
      const state = after(listed(a, b), converted(a, detailed), converted(b))
      expect(hasDetails(state)).toBe(true)
      const texts = async (keep: boolean) =>
        Promise.all(
          [...entriesOf(state, "jpg", keep).values()].flat().map(({ blob }) => blob.text()),
        )
      expect(await texts(false)).toEqual(["bare", "0"])
      expect(await texts(true)).toEqual(["detailed", "0"])
    })
  })

  it("say each thing they are missing once", () => {
    const lossy = result(1, ["transparency"])
    const state = after(listed(a, b), converted(a, lossy), converted(b, lossy))
    expect(lossesOf(state)).toEqual(["transparency"])
    expect(lossesOf(reduce(state, listed()))).toEqual([])
  })
})
