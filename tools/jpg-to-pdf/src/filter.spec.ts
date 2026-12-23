import { describe, expect, it } from "@trustytoolkit/utils/test"

import { filterRows } from "./filter.ts"

const row = (...reds: number[]) => reds.flatMap((red) => [red, 10, 20, 255])

describe("filterRows", () => {
  it("stores each row as its difference from the one above, without opacity", () => {
    const { rows, last } = filterRows(new Uint8ClampedArray([...row(5, 6), ...row(4, 6)]), 2)
    expect([...rows]).toEqual([2, 5, 10, 20, 6, 10, 20, 2, 255, 0, 0, 0, 0, 0])
    expect([...last]).toEqual([4, 10, 20, 6, 10, 20])
  })

  it("gives the same rows when an image comes in strips", () => {
    const strips = [row(1), row(7), row(3)]
    const whole = filterRows(new Uint8ClampedArray(strips.flat()), 1)
    const first = filterRows(new Uint8ClampedArray(strips.slice(0, 2).flat()), 1)
    const second = filterRows(new Uint8ClampedArray(strips[2] ?? []), 1, first.last)
    expect([...first.rows, ...second.rows]).toEqual([...whole.rows])
  })
})
