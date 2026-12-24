import { isSame, join, two } from "../bytes.ts"
import { Refusal } from "../split.ts"
import { codesOf, endOf, type Codes } from "./jpegScan.ts"

/** Compressed pixels, in as many pieces as they start afresh. */
export type Scan = readonly Uint8Array[]

export const segment = (marker: number, data: Uint8Array): Uint8Array =>
  join(Uint8Array.of(0xff, marker), two(data.length + 2), data)

type Component = {
  /** The name by which the scans call it, in the old file and in the new one. */
  id: number
  name: number
  across: number
  down: number
  table: number
  /** How exact each of its 64 numbers is so far, in bits still missing. -1 if it isn't there yet. */
  exact: number[]
  /** Which of these aren't zero, for each block. Only filled for a JPG that comes in rounds. */
  known: Uint32Array
}

type Frame = { marker: number; width: number; height: number; components: Component[] }

/** A table from the old file. One that no scan uses isn't in the new one. */
type Table = { data: Uint8Array; used: boolean; codes?: Codes }

/** The kinds of JPG that browsers show: baseline, extended and progressive. */
const kinds = new Set([0xc0, 0xc1, 0xc2])
const progressive = 0xc2

/** The names that stand for red, green and blue. By any others, colors count as stored smaller. */
const primaries = [0x52, 0x47, 0x42]

const refuse = (): never => {
  throw new Refusal("damaged")
}

/** Names that programs use for the colors, so that they say nothing about a photo. */
const isUsual = (ids: readonly number[]): boolean =>
  [0, 1].some((first) => ids.every((id, index) => id === first + index))

const readFrame = (marker: number, data: Uint8Array): Frame => {
  const [bits, h1 = 0, h2 = 0, w1 = 0, w2 = 0, count = 0] = data
  if (!kinds.has(marker) || bits !== 8 || data.length !== 6 + count * 3) return refuse()
  const ids = Array.from({ length: count }, (_, index) => data[6 + index * 3] ?? 0)
  const isRgb = ids.length === 3 && ids.every((id, index) => id === primaries[index])
  const components = ids.map((id, index) => {
    const [factors = 0, table = 0] = data.subarray(7 + index * 3)
    const [across, down] = [factors >> 4, factors & 15]
    if (across < 1 || across > 4 || down < 1 || down > 4 || table > 3) return refuse()
    const exact = Array.from({ length: 64 }, () => -1)
    const known = new Uint32Array()
    return { id, name: isRgb ? id : index + 1, across, down, table, exact, known }
  })
  const frame = { marker, width: (w1 << 8) | w2, height: (h1 << 8) | h2, components }
  const isKnown = [1, 3, 4].includes(count) && new Set(ids).size === count
  return isKnown && frame.width > 0 && frame.height > 0 ? frame : refuse()
}

const writeFrame = ({ marker, width, height, components }: Frame): Uint8Array =>
  segment(
    marker,
    join(
      Uint8Array.of(8),
      two(height),
      two(width),
      Uint8Array.of(components.length),
      ...components.map(({ name, across, down, table }) =>
        Uint8Array.of(name, (across << 4) | down, table),
      ),
    ),
  )

/** How many steps a scan has, after each of which it could start afresh. */
const stepsOf = ({ width, height, components }: Frame, own: readonly Component[]): number => {
  const [across, down] = [
    Math.max(...components.map((one) => one.across)),
    Math.max(...components.map((one) => one.down)),
  ]
  const [only] = own
  if (own.length === 1 && only) {
    return (
      Math.ceil(Math.ceil((width * only.across) / across) / 8) *
      Math.ceil(Math.ceil((height * only.down) / down) / 8)
    )
  }
  return Math.ceil(width / (8 * across)) * Math.ceil(height / (8 * down))
}

/** The codes have to fit: each one more bit has room for twice as many. */
const isCode = (counts: Uint8Array): boolean => {
  let free = 1
  return counts.every((count) => {
    free = free * 2 - count
    return free >= 0
  })
}

/** Each scan adds something that wasn't there. One that doesn't isn't part of the picture. */
const advance = (own: readonly Component[], [first, last, high, low]: readonly number[]) => {
  const [from = 0, to = 0, before = 0, after = 0] = [first, last, high, low]
  const isDc = from === 0
  if (isDc ? to !== 0 : own.length !== 1 || to < from || to > 63) refuse()
  if (after > 13 || (before > 0 && after !== before - 1)) refuse()
  for (const { exact } of own) {
    if (!isDc && exact[0] === -1) refuse()
    for (let index = from; index <= to; index += 1) {
      if (exact[index] !== (before === 0 ? -1 : before)) refuse()
      exact[index] = after
    }
  }
}

type Slots = Map<number, Table>

/**
 * Takes a JPG's picture apart and puts it together again. Everything but the compressed pixels is
 * written from what was read, and only as far as the pixels need it. These are copied, up to where
 * they end.
 */
export const createPicture = () => {
  const [steps, codes]: [Slots, Slots] = [new Map(), new Map()]
  /** What the new file says so far, by the same numbers. */
  const [writtenSteps, writtenCodes] = [
    new Map<number, Uint8Array>(),
    new Map<number, Uint8Array>(),
  ]
  const all: { used: boolean }[] = []
  const parts: Uint8Array[] = []
  let frame: Frame | undefined
  let interval = { value: 0, used: true }
  let writtenInterval = 0
  let changed = false
  let hasRest = false

  const define = (slots: Slots, slot: number, data: Uint8Array) => {
    const table = { data, used: false }
    slots.set(slot, table)
    all.push(table)
  }

  const readSteps = (data: Uint8Array) => {
    let at = 0
    while (at < data.length) {
      const head = data[at] ?? 0
      const end = at + 1 + (head >> 4 === 0 ? 64 : 128)
      if (head >> 4 > 1 || (head & 15) > 3 || end > data.length) refuse()
      define(steps, head & 15, data.subarray(at, end))
      at = end
    }
  }

  const readCodes = (data: Uint8Array) => {
    let at = 0
    while (at < data.length) {
      const head = data[at] ?? 0
      const counts = data.subarray(at + 1, at + 17)
      const end = at + 17 + counts.reduce((sum, count) => sum + count, 0)
      const values = data.subarray(at + 17, end)
      const isDistinct = new Set(values).size === values.length
      if (![0, 1].includes(head >> 4) || (head & 15) > 3 || end > data.length) refuse()
      if (!isDistinct || !isCode(counts)) refuse()
      define(codes, head, data.subarray(at, end))
      at = end
    }
  }

  const add = (marker: number, data: Uint8Array) => {
    if (marker === 0xdb) readSteps(data)
    else if (marker === 0xc4) readCodes(data)
    else if (marker === 0xdd) {
      if (data.length !== 2) refuse()
      const value = ((data[0] ?? 0) << 8) | (data[1] ?? 0)
      interval = { value, used: value === 0 }
      all.push(interval)
    } else {
      if (frame !== undefined) refuse()
      frame = readFrame(marker, data)
      const ids = frame.components.map(({ id }) => id)
      changed ||= !isUsual(ids) && frame.components.some(({ id, name }) => id !== name)
    }
  }

  /** Writes the tables that a scan needs, unless they are there already. */
  const use = (marker: number, slots: Slots, written: Map<number, Uint8Array>, slot: number) => {
    const table = slots.get(slot) ?? refuse()
    table.used = true
    const before = written.get(slot)
    if (before && isSame(before, table.data)) return
    written.set(slot, table.data)
    parts.push(segment(marker, table.data))
  }

  const codesIn = (slot: number): Codes => {
    const table = codes.get(slot) ?? refuse()
    table.codes ??= codesOf(table.data.subarray(1, 17), table.data.subarray(17))
    return table.codes
  }

  const scan = (data: Uint8Array, pixels: Scan) => {
    if (frame === undefined) return refuse()
    const isFirst = parts.length === 0
    const count = data[0] ?? 0
    if (data.length !== 4 + count * 2) return refuse()
    const used = Array.from({ length: count }, (_, index) => {
      const id = data[1 + index * 2]
      const code = data[2 + index * 2] ?? 0
      const component = frame?.components.find((one) => one.id === id)
      return component ? { component, dc: code >> 4, ac: code & 15 } : refuse()
    })
    const components = used.map(({ component }) => component)
    if (count === 0 || new Set(components).size !== count) return refuse()
    const [first = 0, last = 0, bits = 0] = data.subarray(1 + count * 2)
    const range = [first, last, bits >> 4, bits & 15]
    const isProgressive = frame.marker === progressive
    if (isProgressive) advance(components, range)
    else {
      // These numbers only mean something in a progressive one.
      changed ||= first !== 0 || last !== 63 || bits !== 0
      for (const { exact } of components) {
        if (exact[0] !== -1) refuse()
        exact.fill(0)
      }
    }

    const needsDc = !isProgressive || (first === 0 && bits >> 4 === 0)
    const needsAc = !isProgressive || first > 0
    for (const { table } of components) use(0xdb, steps, writtenSteps, table)
    if (isFirst) parts.push(writeFrame(frame))
    for (const { dc, ac } of used) {
      if (needsDc) use(0xc4, codes, writtenCodes, dc)
      if (needsAc) use(0xc4, codes, writtenCodes, 16 | ac)
    }

    const amount = stepsOf(frame, components)
    const length = interval.value === 0 ? amount : interval.value
    if (pixels.length !== Math.ceil(amount / length)) return refuse()
    const next = pixels.length === 1 ? 0 : length
    if (next > 0) interval.used = true
    if (next !== writtenInterval) {
      writtenInterval = next
      parts.push(segment(0xdd, two(next)))
    }
    parts.push(
      segment(
        0xda,
        join(
          Uint8Array.of(count),
          ...used.map(({ component: { name }, dc, ac }) =>
            Uint8Array.of(name, ((needsDc ? dc : 0) << 4) | (needsAc ? ac : 0)),
          ),
          isProgressive ? Uint8Array.of(first, last, bits) : Uint8Array.of(0, 63, 0),
        ),
      ),
    )
    const own = used.map(({ component, dc, ac }) => {
      if (first > 0 && component.known.length === 0) component.known = new Uint32Array(amount * 2)
      return {
        blocks: used.length === 1 ? 1 : component.across * component.down,
        dc: needsDc ? codesIn(dc) : undefined,
        ac: needsAc ? codesIn(16 | ac) : undefined,
        known: component.known,
      }
    })
    const stage = isProgressive ? { first, last, before: bits >> 4 } : undefined
    for (const [index, piece] of pixels.entries()) {
      const start = index * length
      const end = endOf(piece, own, start, Math.min(length, amount - start), stage)
      // Whatever comes behind the last code isn't part of the picture.
      if (end < piece.length) hasRest = true
      if (index > 0) parts.push(Uint8Array.of(0xff, 0xd0 + ((index - 1) % 8)))
      parts.push(piece.subarray(0, end))
    }
    return undefined
  }

  /** The parts of the new file, its size and colors, and whether something isn't in it. */
  const finish = () => {
    const { components, width, height } = frame ?? refuse()
    if (components.some(({ exact }) => exact[0] === -1)) refuse()
    return {
      parts,
      count: components.length,
      size: { width, height },
      changed: changed || hasRest || all.some(({ used }) => !used),
    }
  }

  return { add, scan, finish }
}

export type Picture = ReturnType<typeof createPicture>
