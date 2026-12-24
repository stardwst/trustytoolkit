import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { dropAt, isSame, moveBy, originalOrder, placeAt, placeOf, reverse } from "./order.ts"

const five = originalOrder(5)

describe("the order of pages", () => {
  it("starts as the document has it", () => {
    expect(five).toEqual([1, 2, 3, 4, 5])
    expect(isSame(five, [1, 2, 3, 4, 5])).toBe(true)
    expect(isSame(five, [1, 2, 3, 5, 4])).toBe(false)
  })

  it.each([
    { pages: [4], place: 1, order: [4, 1, 2, 3, 5] },
    { pages: [1], place: 5, order: [2, 3, 4, 5, 1] },
    { pages: [2], place: 2, order: [1, 2, 3, 4, 5] },
    // They keep their order among themselves.
    { pages: [5, 2], place: 1, order: [2, 5, 1, 3, 4] },
    { pages: [1, 2], place: 5, order: [3, 4, 5, 1, 2] },
  ])("gives pages $pages place $place", ({ pages, place, order }) => {
    expect(placeAt(five, new Set(pages), place)).toEqual(order)
  })

  it.each([
    { pages: [1], gap: 0, order: [1, 2, 3, 4, 5] },
    { pages: [1], gap: 1, order: [1, 2, 3, 4, 5] },
    { pages: [1], gap: 2, order: [2, 1, 3, 4, 5] },
    { pages: [5], gap: 0, order: [5, 1, 2, 3, 4] },
    { pages: [2, 4], gap: 5, order: [1, 3, 5, 2, 4] },
    { pages: [2, 4], gap: 3, order: [1, 3, 2, 4, 5] },
  ])("drops pages $pages behind $gap others", ({ pages, gap, order }) => {
    expect(dropAt(five, new Set(pages), gap)).toEqual(order)
  })

  it.each([
    { pages: [3], by: -1, order: [1, 3, 2, 4, 5] },
    { pages: [3], by: 1, order: [1, 2, 4, 3, 5] },
    { pages: [2, 3], by: 1, order: [1, 4, 2, 3, 5] },
    { pages: [2], by: 100, order: [1, 3, 4, 5, 2] },
    { pages: [4], by: -100, order: [4, 1, 2, 3, 5] },
  ])("moves pages $pages by $by", ({ pages, by, order }) => {
    expect(moveBy(five, new Set(pages), by)).toEqual(order)
  })

  context("when pages are at an end already", () => {
    it("leaves them there", () => {
      expect(moveBy(five, new Set([1]), -1)).toEqual(five)
      expect(moveBy(five, new Set([4, 5]), 1)).toEqual(five)
    })
  })

  it("knows where pages are", () => {
    expect(placeOf([3, 1, 2], new Set([1, 2]))).toBe(2)
  })

  it("turns the whole document around, and back", () => {
    expect(reverse(five)).toEqual([5, 4, 3, 2, 1])
    expect(reverse(reverse(five))).toEqual(five)
  })
})
