import { kinds, rowAt, type Rows } from "./rows.ts"

/** How many equal lines stay in view before and after a difference. */
const around = 3

/** Hiding fewer lines than this would save nothing. */
const worth = 4

/** Equal rows that are hidden behind a button, and how many of them have differences that are ignored. */
export type Fold = { start: number; count: number; alike: number }

/** What is shown: rows by their place, and folds by theirs, below zero. */
export type Entries = { list: Int32Array; folds: ReadonlyMap<number, Fold>; isCut: boolean }

/** More would make the page higher than browsers can handle, and nobody reads that many. */
export const mostEntries = 100_000

/** Stands for the fold that starts at a row. */
const foldAt = (start: number): number => -start - 1

const alikeIn = (rows: Rows, start: number, stop: number): number => {
  let count = 0
  for (let index = start; index < stop; index += 1) {
    if (rowAt(rows, index).kind === kinds.alike) count += 1
  }
  return count
}

const isEqual = (rows: Rows, index: number): boolean => {
  const { kind } = rowAt(rows, index)
  return kind === kinds.same || kind === kinds.alike
}

/** Hides long runs of equal rows, except for those that a person has opened. */
export const entriesOf = (rows: Rows, opened: ReadonlySet<number>): Entries => {
  const length = rows.length / 3
  const list: number[] = []
  const folds = new Map<number, Fold>()
  let index = 0
  while (index < length && list.length <= mostEntries) {
    let end = index
    while (end < length && isEqual(rows, end)) end += 1
    const start = index === 0 ? 0 : index + around
    const stop = end === length ? length : end - around
    if (stop - start >= worth && !opened.has(start)) {
      for (; index < start; index += 1) list.push(index)
      folds.set(foldAt(start), { start, count: stop - start, alike: alikeIn(rows, start, stop) })
      list.push(foldAt(start))
      index = stop
    }
    for (; index < end; index += 1) list.push(index)
    while (index < length && list.length <= mostEntries && !isEqual(rows, index)) {
      list.push(index)
      index += 1
    }
  }
  const isCut = list.length > mostEntries
  return { list: Int32Array.from(list.slice(0, mostEntries)), folds, isCut }
}
