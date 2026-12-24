import { Refusal } from "../split.ts"

/**
 * The compressed pixels of a JPG are codes of different lengths, one right after the other. Reading
 * them, without drawing the picture, is the only way to know where they end, and whether they are
 * whole: anything can follow the last one, and no program that shows pictures would say so.
 */

/** What a code stands for, by the 16 bits that start with it: its length and its value. */
export type Codes = Uint16Array

export const codesOf = (counts: Uint8Array, values: Uint8Array): Codes => {
  const codes = new Uint16Array(65_536)
  let [next, at] = [0, 0]
  for (const [index, count] of counts.entries()) {
    const width = 2 ** (15 - index)
    for (let one = 0; one < count; one += 1) {
      codes.fill(((index + 1) << 8) | (values[at] ?? 0), next, next + width)
      next += width
      at += 1
    }
  }
  return codes
}

const refuse = (): never => {
  throw new Refusal("damaged")
}

const createReader = (data: Uint8Array) => {
  let [at, loaded, held, count, missing] = [0, 0, 0, 0, 0]
  /** Where each of the last bytes that were taken ends. */
  const ends = new Uint32Array(8)

  const fill = () => {
    while (count <= 16) {
      let byte = 0
      if (at < data.length) {
        byte = data[at] ?? 0
        // A zero is put after each of these, so that it doesn't look like a marker.
        at += byte === 0xff ? 2 : 1
        loaded += 1
        ends[loaded & 7] = at
      } else missing += 8
      held = (held << 8) | byte
      count += 8
    }
  }

  return {
    bits: (size: number): number => {
      if (size === 0) return 0
      if (count < size) fill()
      count -= size
      return (held >>> count) & ((1 << size) - 1)
    },
    code: (codes: Codes): number => {
      if (count < 16) fill()
      const entry = codes[(held >>> (count - 16)) & 0xffff] ?? 0
      if (entry === 0) refuse()
      count -= entry >> 8
      return entry & 255
    },
    /** Where the byte with the last code ends. */
    end: (): number => {
      const left = count - missing
      if (left < 0) return refuse()
      // The bits that fill up the last byte are all the same, whoever wrote the file.
      const all = (1 << (left & 7)) - 1
      const rest = (held >>> (count - (left & 7))) & all
      if (rest !== 0 && rest !== all) return refuse()
      return Math.min(data.length, ends[(loaded - (left >> 3)) & 7] ?? 0)
    },
  }
}

type Reader = ReturnType<typeof createReader>

/** A color that is part of a scan, with the codes that it uses there. */
export type Part = {
  /** How many blocks of 64 pixels one step has. */
  blocks: number
  dc: Codes | undefined
  ac: Codes | undefined
  /** Which of the 64 numbers of each block are known not to be zero, by one bit each. */
  known: Uint32Array
}

/** Which of the 64 numbers a scan has, and which of their bits. */
export type Stage = { first: number; last: number; before: number }

const none: Codes = new Uint16Array(65_536)

/** Blocks as the usual kind of JPG has them, complete and one after another. */
const readWhole = (reader: Reader, { dc = none, ac = none }: Part) => {
  reader.bits(reader.code(dc) & 15)
  for (let index = 1; index < 64;) {
    const code = reader.code(ac)
    const size = code & 15
    if (size === 0) {
      if (code !== 0xf0) return
      index += 16
    } else {
      index += (code >> 4) + 1
      reader.bits(size)
    }
    if (index > 64) refuse()
  }
}

const has = (known: Uint32Array, block: number, index: number): boolean =>
  (((known[block * 2 + (index >> 5)] ?? 0) >>> (index & 31)) & 1) === 1

const add = (known: Uint32Array, block: number, index: number) => {
  const place = block * 2 + (index >> 5)
  known[place] = (known[place] ?? 0) | (1 << (index & 31))
}

/** Reads some of the numbers of a block for the first time, and gives how many blocks have none. */
const readFirst = (
  reader: Reader,
  { ac = none, known }: Part,
  block: number,
  { first, last }: Stage,
): number => {
  for (let index = first; index <= last;) {
    const code = reader.code(ac)
    const [skip, size] = [code >> 4, code & 15]
    if (size === 0 && skip < 15) return 2 ** skip - 1 + reader.bits(skip)
    index += skip
    if (index > last) refuse()
    if (size > 0) {
      reader.bits(size)
      add(known, block, index)
    }
    index += 1
  }
  return 0
}

/** One more bit for each number that is known, and those that only now aren't zero anymore. */
const readMore = (
  reader: Reader,
  { ac = none, known }: Part,
  block: number,
  { first, last }: Stage,
  empty: number,
): number => {
  let index = first
  let run = empty
  while (run === 0 && index <= last) {
    const code = reader.code(ac)
    const size = code & 15
    let skip = code >> 4
    if (size > 1) refuse()
    if (size === 0 && skip < 15) run = 2 ** skip + reader.bits(skip)
    else {
      if (size === 1) reader.bits(1)
      while (index <= last) {
        if (has(known, block, index)) reader.bits(1)
        else {
          if (skip === 0) break
          skip -= 1
        }
        index += 1
      }
      if (size === 1) {
        if (index > last) refuse()
        add(known, block, index)
      }
      index += 1
    }
  }
  if (run === 0) return 0
  for (; index <= last; index += 1) if (has(known, block, index)) reader.bits(1)
  return run - 1
}

/**
 * Reads the pixels between two fresh starts, which are as many steps from `start` on, and gives
 * where they end. `stage` is for a JPG that comes in rounds, each of which adds to the ones before.
 */
export const endOf = (
  data: Uint8Array,
  parts: readonly Part[],
  start: number,
  steps: number,
  stage: Stage | undefined,
): number => {
  const reader = createReader(data)
  const [only] = parts
  let empty = 0
  for (let step = start; step < start + steps; step += 1) {
    if (stage !== undefined && stage.first > 0 && only) {
      if (stage.before > 0) empty = readMore(reader, only, step, stage, empty)
      else if (empty > 0) empty -= 1
      else empty = readFirst(reader, only, step, stage)
    } else {
      for (const part of parts) {
        for (let block = 0; block < part.blocks; block += 1) {
          if (stage === undefined) readWhole(reader, part)
          else if (stage.before > 0) reader.bits(1)
          else reader.bits(reader.code(part.dc ?? none) & 15)
        }
      }
    }
  }
  if (empty > 0) refuse()
  return reader.end()
}
