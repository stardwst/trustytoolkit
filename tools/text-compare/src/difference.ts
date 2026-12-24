import type { Work } from "./work.ts"

/** Says of each entry whether it has a counterpart on the other side (0) or not (1). */
export type Changes = { removed: Uint8Array; added: Uint8Array }

/** A part of both sides that is still to be compared: `from` and `to` in the first, then the second. */
type Box = [from: number, to: number, start: number, end: number]

type Split = { x: number; y: number }

const highest = (numbers: Int32Array): number =>
  numbers.reduce((most, number) => (number > most ? number : most), -1)

/** Leaves out what the other side never has. That can't have a counterpart, so nothing is lost. */
const shared = (all: Int32Array, others: Int32Array, kinds: number, changed: Uint8Array) => {
  const known = new Uint8Array(kinds)
  for (const kind of others) known[kind] = 1
  const places = new Int32Array(all.length)
  let count = 0
  all.forEach((kind, place) => {
    if (known[kind] === 1) {
      places[count] = place
      count += 1
    } else changed[place] = 1
  })
  return places.subarray(0, count)
}

/**
 * Finds a point that a shortest way through the box goes through, from both ends at once. That is quick
 * where the sides have much in common. Gives nothing once the other way would be quicker.
 *
 * Eugene W. Myers, "An O(ND) Difference Algorithm and Its Variations", 1986.
 */
const meet = function* (
  first: Int32Array,
  second: Int32Array,
  [from, to, start, end]: Box,
  worth: () => number,
): Work<Split | undefined> {
  const width = to - from
  const height = end - start
  const slant = width - height
  const isOdd = slant % 2 !== 0
  const most = Math.ceil((width + height) / 2)
  const middle = most + 1
  const ahead = new Int32Array(2 * most + 3).fill(-1)
  const back = new Int32Array(2 * most + 3).fill(-1)
  ahead[middle + 1] = 0
  back[middle + 1] = 0
  // Diagonals that have left the box, at both sides of each way.
  let [aheadLow, aheadHigh, backLow, backHigh] = [0, 0, 0, 0]
  let limit = Infinity
  let spent = 0

  for (let step = 0; step <= most; step += 1) {
    // A single entry can't be halved. The way past it is narrow, and quick.
    if (step === 128 && width > 1) limit = worth()
    if (spent > limit) return undefined
    spent += 2 * step + 1 - (aheadLow + aheadHigh + backLow + backHigh) / 2
    if (step % 64 === 0) yield

    for (let line = aheadLow - step; line <= step - aheadHigh; line += 2) {
      const at = middle + line
      const [below, above] = [ahead[at - 1] ?? -1, ahead[at + 1] ?? -1]
      let x = line === -step || (line !== step && below < above) ? above : below + 1
      let y = x - line
      while (x < width && y < height && first[from + x] === second[start + y]) {
        x += 1
        y += 1
      }
      ahead[at] = x
      if (x > width) aheadHigh += 2
      else if (y > height) aheadLow += 2
      else if (isOdd) {
        const other = back[middle + slant - line] ?? -1
        if (other !== -1 && x >= width - other) return { x: from + x, y: start + y }
      }
    }

    for (let line = backLow - step; line <= step - backHigh; line += 2) {
      const at = middle + line
      const [below, above] = [back[at - 1] ?? -1, back[at + 1] ?? -1]
      let x = line === -step || (line !== step && below < above) ? above : below + 1
      let y = x - line
      while (x < width && y < height && first[to - x - 1] === second[end - y - 1]) {
        x += 1
        y += 1
      }
      back[at] = x
      if (x > width) backHigh += 2
      else if (y > height) backLow += 2
      else if (!isOdd) {
        const other = ahead[middle + slant - line] ?? -1
        if (other !== -1 && other >= width - x) {
          return { x: from + other, y: start + other - (slant - line) }
        }
      }
    }
  }
  return undefined
}

/**
 * Says how many entries of `rows` have a counterpart in each beginning of `columns`, in order. It works
 * on 32 columns at a time, and skips those that nothing in a row matches.
 *
 * Maxime Crochemore and others, "A fast and practical bit-vector algorithm for the longest common
 * subsequence problem", 2001.
 */
const countCommon = function* (
  rows: Int32Array,
  columns: Int32Array,
  heads: Int32Array,
): Work<Int32Array> {
  const words = Math.ceil(columns.length / 32)
  const open = new Int32Array(words).fill(-1)
  const next = new Int32Array(columns.length)
  const often = new Map<number, Int32Array>()
  const counts = new Map<number, number>()
  for (let column = columns.length - 1; column >= 0; column -= 1) {
    const kind = columns[column] ?? 0
    next[column] = heads[kind] ?? -1
    heads[kind] = column
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }
  for (const [kind, count] of counts) if (count > words) often.set(kind, new Int32Array(words))
  columns.forEach((kind, column) => {
    const mask = often.get(kind)
    if (mask) mask[column >> 5] = (mask[column >> 5] ?? 0) | (1 << (column & 31))
  })

  for (let row = 0; row < rows.length; row += 1) {
    if (row % 128 === 0) yield
    const kind = rows[row] ?? 0
    const mask = often.get(kind)
    if (mask) addRow(open, mask)
    else addSparseRow(open, heads[kind] ?? -1, next)
  }

  for (const kind of columns) heads[kind] = -1
  const common = new Int32Array(columns.length + 1)
  let count = 0
  for (let column = 0; column < columns.length; column += 1) {
    if ((((open[column >> 5] ?? 0) >>> (column & 31)) & 1) === 0) count += 1
    common[column + 1] = count
  }
  return common
}

const addRow = (open: Int32Array, mask: Int32Array): void => {
  let carry = 0
  for (let word = 0; word < open.length; word += 1) {
    const before = open[word] ?? 0
    const matches = before & (mask[word] ?? 0)
    const sum = (before + matches + carry) | 0
    carry = (matches | (before & ~sum)) >>> 31
    open[word] = sum | (before & ~matches)
  }
}

const addSparseRow = (open: Int32Array, head: number, next: Int32Array): void => {
  let column = head
  let carry = 0
  let word = 0
  while (column !== -1 || carry === 1) {
    if (carry === 0) word = column >> 5
    if (word >= open.length) return
    let mask = 0
    while (column !== -1 && column >> 5 === word) {
      mask |= 1 << (column & 31)
      column = next[column] ?? -1
    }
    const before = open[word] ?? 0
    const matches = before & mask
    const sum = (before + matches + carry) | 0
    carry = (matches | (before & ~sum)) >>> 31
    open[word] = sum | (before & ~matches)
    word += 1
  }
}

/** Finds a point as `meet` does, by trying all of them for half of the first side. */
const halve = function* (
  first: Int32Array,
  second: Int32Array,
  [from, to, start, end]: Box,
  heads: Int32Array,
): Work<Split> {
  const x = (from + to) >> 1
  const columns = second.subarray(start, end)
  const before = yield* countCommon(first.subarray(from, x), columns, heads)
  const after = yield* countCommon(first.subarray(x, to).toReversed(), columns.toReversed(), heads)
  let best = 0
  let most = -1
  for (let y = 0; y <= columns.length; y += 1) {
    const common = (before[y] ?? 0) + (after[columns.length - y] ?? 0)
    if (common > most) {
      most = common
      best = y
    }
  }
  return { x, y: start + best }
}

/** What `halve` costs, in steps of `meet`. One of those takes as long as eight words of 32 columns. */
const costOf = (
  first: Int32Array,
  second: Int32Array,
  [from, to, start, end]: Box,
  counts: Int32Array,
): number => {
  for (let y = start; y < end; y += 1) counts[second[y] ?? 0] = (counts[second[y] ?? 0] ?? 0) + 1
  const words = (end - start) / 32
  let steps = 0
  for (let x = from; x < to; x += 1) steps += Math.min(words, 4 * (counts[first[x] ?? 0] ?? 0))
  for (let y = start; y < end; y += 1) counts[second[y] ?? 0] = 0
  return 50_000 + steps / 8 + 4 * (to - from + end - start)
}

/**
 * Compares two lists of numbers, where equal numbers stand for equal entries. The changes are always as
 * few as possible, however different the two are.
 */
export const compare = function* (first: Int32Array, second: Int32Array): Work<Changes> {
  const removed = new Uint8Array(first.length)
  const added = new Uint8Array(second.length)
  const kinds = Math.max(highest(first), highest(second)) + 1
  const places = shared(first, second, kinds, removed)
  const others = shared(second, first, kinds, added)
  const left = places.map((place) => first[place] ?? 0)
  const right = others.map((place) => second[place] ?? 0)
  const heads = new Int32Array(kinds).fill(-1)
  const counts = new Int32Array(kinds)

  const boxes: Box[] = [[0, left.length, 0, right.length]]
  for (let box = boxes.pop(); box !== undefined; box = boxes.pop()) {
    let [from, to, start, end] = box
    while (from < to && start < end && left[from] === right[start]) {
      from += 1
      start += 1
    }
    while (from < to && start < end && left[to - 1] === right[end - 1]) {
      to -= 1
      end -= 1
    }
    if (from === to || start === end) {
      for (let x = from; x < to; x += 1) removed[places[x] ?? 0] = 1
      for (let y = start; y < end; y += 1) added[others[y] ?? 0] = 1
      continue
    }
    const rest: Box = [from, to, start, end]
    const { x, y } =
      (yield* meet(left, right, rest, () => costOf(left, right, rest, counts))) ??
      (yield* halve(left, right, rest, heads))
    boxes.push([from, x, start, y], [x, to, y, end])
  }
  return { removed, added }
}
