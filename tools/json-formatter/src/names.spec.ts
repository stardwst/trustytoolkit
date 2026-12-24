import { describe, expect, it } from "@trustytoolkit/utils/test"

import { remember } from "./names.ts"

describe("remember", () => {
  it("holds 500,000 names at a time, and has room again when an object ends", () => {
    const memory = remember()
    let { names } = memory.add(undefined, '"0"')
    for (let index = 1; index < 600_000; index += 1) ({ names } = memory.add(names, `"${index}"`))
    expect(memory.add(names, '"499999"').known).toBe(true)
    expect(memory.add(names, '"500000"').known).toBe(false)
    memory.drop(names)
    const other = memory.add(undefined, '"a"')
    expect(memory.add(other.names, '"a"').known).toBe(true)
  })
})
