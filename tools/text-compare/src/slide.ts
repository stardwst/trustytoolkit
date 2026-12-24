import type { Changes } from "./difference.ts"

/** Entries next to each other that have no counterpart, from `start` to before `end`. */
type Group = { start: number; end: number }

/** Steps through the groups of one side. There is one, often empty, between any two that stayed. */
const groupsOf = (changed: Uint8Array) => {
  const group: Group = { start: 0, end: 0 }
  while (changed[group.end] === 1) group.end += 1
  return {
    group,
    next: (): boolean => {
      if (group.end >= changed.length) return false
      group.start = group.end + 1
      group.end = group.start
      while (changed[group.end] === 1) group.end += 1
      return true
    },
    previous: (): void => {
      group.end = group.start - 1
      group.start = group.end
      while (group.start > 0 && changed[group.start - 1] === 1) group.start -= 1
    },
  }
}

const slideIn = (
  kinds: Int32Array,
  changed: Uint8Array,
  others: Uint8Array,
  blanks: ReadonlySet<number>,
): void => {
  const { group, next } = groupsOf(changed)
  const other = groupsOf(others)

  /** Moves the group by one, if the entry that it takes in is the same as the one that it gives up. */
  const up = (): boolean => {
    if (group.start === 0 || kinds[group.start - 1] !== kinds[group.end - 1]) return false
    group.start -= 1
    group.end -= 1
    changed[group.start] = 1
    changed[group.end] = 0
    while (group.start > 0 && changed[group.start - 1] === 1) group.start -= 1
    other.previous()
    return true
  }
  const down = (): boolean => {
    if (group.end >= changed.length || kinds[group.start] !== kinds[group.end]) return false
    changed[group.start] = 0
    changed[group.end] = 1
    group.start += 1
    group.end += 1
    while (changed[group.end] === 1) group.end += 1
    other.next()
    return true
  }
  const isParagraph = (): boolean => blanks.has(kinds[group.end - 1] ?? -1)
  const meets = (): boolean => other.group.end > other.group.start

  do {
    if (group.end > group.start) {
      let size: number
      let met: number
      let whole: number
      do {
        size = group.end - group.start
        while (up());
        met = meets() ? group.end : Infinity
        whole = isParagraph() ? group.end : Infinity
        while (down()) {
          if (meets()) met = group.end
          if (isParagraph()) whole = group.end
        }
      } while (group.end - group.start !== size)
      const best = met === Infinity ? whole : met
      while (group.end > best && up());
    }
    other.next()
  } while (next())
}

/**
 * The same change can often be said in several ways, as in a list where each entry ends with the same
 * line. This joins groups that can meet, puts what was removed next to what was added in its place, and
 * otherwise takes the last way that ends with one of the `blanks`, or the last one. The number of
 * changes stays.
 */
export const slide = (
  first: Int32Array,
  second: Int32Array,
  { removed, added }: Changes,
  blanks: ReadonlySet<number>,
): Changes => {
  slideIn(first, removed, added, blanks)
  slideIn(second, added, removed, blanks)
  return { removed, added }
}
