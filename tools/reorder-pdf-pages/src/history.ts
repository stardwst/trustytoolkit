import { isSame, originalOrder, type Order } from "./order.ts"

/** The order that pages have, and those that they had before, the last one at the end. */
export type History = { order: Order; past: readonly Order[] }

export const startOf = (count: number): History => ({ order: originalOrder(count), past: [] })

/** A step that changes nothing is none, so that taking it back doesn't seem to do nothing. */
export const step = (history: History, order: Order): History =>
  isSame(history.order, order) ? history : { order, past: [...history.past, history.order] }

export const undo = ({ order, past }: History): History => ({
  order: past.at(-1) ?? order,
  past: past.slice(0, -1),
})
