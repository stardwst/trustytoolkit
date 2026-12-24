/** The pages of a document, counted from 1 as it has them, in the order that they get. */
export type Order = readonly number[]

export const originalOrder = (count: number): Order =>
  Array.from({ length: count }, (_, index) => index + 1)

export const isSame = (one: Order, other: Order): boolean =>
  one.length === other.length && one.every((page, index) => page === other[index])

/**
 * Puts pages next to each other, in the order that they are in, so that the first of them gets a
 * place, counted from 1. Where there isn't room for all of them, they go to the end.
 */
export const placeAt = (order: Order, pages: ReadonlySet<number>, place: number): Order => {
  const moved = order.filter((page) => pages.has(page))
  const others = order.filter((page) => !pages.has(page))
  return others.toSpliced(Math.max(0, place - 1), 0, ...moved)
}

/**
 * Puts pages between two others. `gap` counts the pages in front of it, also those that are moved,
 * so that it is where a person sees it.
 */
export const dropAt = (order: Order, pages: ReadonlySet<number>, gap: number): Order =>
  placeAt(order, pages, order.slice(0, gap).filter((page) => !pages.has(page)).length + 1)

/** The place of the first of some pages, counted from 1. */
export const placeOf = (order: Order, pages: ReadonlySet<number>): number =>
  order.findIndex((page) => pages.has(page)) + 1

/** Moves pages by some places, to the end if `by` is positive. They stop at either end. */
export const moveBy = (order: Order, pages: ReadonlySet<number>, by: number): Order => {
  const place = placeOf(order, pages)
  if (place === 0) return order
  const last = order.length - pages.size + 1
  return placeAt(order, pages, Math.min(Math.max(place + by, 1), last))
}

export const reverse = (order: Order): Order => order.toReversed()
