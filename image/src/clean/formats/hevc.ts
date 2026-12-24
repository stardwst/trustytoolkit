import { isSame, join, two, viewOf } from "../bytes.ts"
import { Refusal } from "../split.ts"

/**
 * The compressed picture consists of units, whose first two bytes say what they are. Those from 16
 * to 21 are the picture, and those from 32 to 34 say how to read it. The rest can hold anything:
 * encoders leave their name and settings there, and decoders pass over what they don't know.
 */
const kindOf = (unit: Uint8Array): number => ((unit[0] ?? 0) >> 1) & 63

const isPicture = (kind: number): boolean => kind >= 16 && kind <= 21
const isSetup = (kind: number): boolean => kind >= 32 && kind <= 34

/** The one that has the size and the way in which colors are kept. */
const sequence = 33

/** Pictures can have further layers, which no decoder of photos looks at. */
const isBase = (unit: Uint8Array): boolean =>
  ((unit[0] ?? 0) & 0x81) === 0 && (unit[1] ?? 0) >> 3 === 0

export type Cleaned = { data: Uint8Array; found: boolean }

/** The units of one picture, each after its length, which takes `size` bytes. */
export const cleanUnits = (data: Uint8Array, size: number): Cleaned => {
  const kept: Uint8Array[] = []
  let [found, isOver, count, start] = [false, false, 0, 0]
  while (start < data.length) {
    const length = data.subarray(start, start + size).reduce((sum, byte) => sum * 256 + byte, 0)
    const end = start + size + length
    if (end > data.length || length < 3) throw new RangeError("The HEIC is cut short.")
    const unit = data.subarray(start + size, end)
    const kind = kindOf(unit)
    if (isPicture(kind) && isBase(unit)) {
      // The first part of a picture is marked. What comes from the second mark on never shows.
      if ((unit[2] ?? 0) >> 7 === 1) isOver = count > 0
      count += 1
    }
    if (!isOver && isBase(unit) && (isPicture(kind) || isSetup(kind))) {
      kept.push(data.subarray(start, end))
    } else found = true
    start = end
  }
  if (count === 0) throw new Refusal("damaged")
  return { data: found ? join(...kept) : data, found }
}

/** How many pixels are cut off at each side. */
export type Cut = { left: number; right: number; top: number; bottom: number }

type Sequence = {
  /** What a decoder has to be able to do, as 12 bytes. */
  needs: Uint8Array
  layers: number
  chroma: number
  depths: [number, number]
  cut: Cut
}

/** Reads the start of the unit that has the size, whose numbers are as many bits long as needed. */
const readSequence = (unit: Uint8Array): Sequence => {
  // A 3 is put after two zeros so that they don't look like the start of a unit.
  const plain: number[] = []
  let zeros = 0
  for (const byte of unit.subarray(2, 200)) {
    if (zeros >= 2 && byte === 3) zeros = 0
    else {
      plain.push(byte)
      zeros = byte === 0 ? zeros + 1 : 0
    }
  }
  let at = 0
  const bit = (): number => {
    const byte = plain[at >> 3]
    if (byte === undefined) throw new RangeError("The HEIC is cut short.")
    at += 1
    return (byte >> (7 - ((at - 1) & 7))) & 1
  }
  const bits = (count: number): number => {
    let value = 0
    for (let index = 0; index < count; index += 1) value = value * 2 + bit()
    return value
  }
  const number = (): number => {
    let count = 0
    while (bit() === 0) count += 1
    return 2 ** count - 1 + bits(count)
  }
  bits(4)
  const layers = bits(3) + 1
  bit()
  const needs = Uint8Array.from({ length: 12 }, () => bits(8))
  if (layers > 1) {
    const marks = Array.from({ length: layers - 1 }, () => [bit(), bit()])
    bits(2 * (9 - layers))
    for (const [profile, level] of marks) bits((profile ? 88 : 0) + (level ? 8 : 0))
  }
  number()
  const chroma = number()
  if (chroma > 3) throw new Refusal("damaged")
  if (chroma === 3) bit()
  number()
  number()
  // Where colors are less exact than brightness, the cut is counted in their pixels.
  const across = chroma === 1 || chroma === 2 ? 2 : 1
  const down = chroma === 1 ? 2 : 1
  const [left = 0, right = 0, top = 0, bottom = 0] =
    bit() === 1 ? [number(), number(), number(), number()] : []
  const cut = {
    left: left * across,
    right: right * across,
    top: top * down,
    bottom: bottom * down,
  }
  return { needs, layers, chroma, depths: [number(), number()], cut }
}

export type Setup = Cleaned & { odd: boolean; size: number; cut: Cut }

/**
 * What a decoder needs to know first: units, sorted by kind, after 22 bytes that repeat what one of
 * them says. These are written anew from it.
 */
export const cleanSetup = (setup: Uint8Array): Setup => {
  const view = viewOf(setup)
  const size = (view.getUint8(21) & 3) + 1
  const units: Uint8Array[] = []
  let at = 23
  for (let list = 0; list < view.getUint8(22); list += 1) {
    const count = view.getUint16(at + 1)
    at += 3
    for (let index = 0; index < count; index += 1) {
      const end = at + 2 + view.getUint16(at)
      if (end > setup.length) throw new RangeError("The HEIC is cut short.")
      const unit = setup.subarray(at + 2, end)
      if (isSetup(kindOf(unit)) && isBase(unit)) units.push(unit)
      at = end
    }
  }
  const main = units.find((unit) => kindOf(unit) === sequence)
  if (main === undefined || size === 3) throw new Refusal("damaged")
  const { needs, layers, chroma, depths, cut } = readSequence(main)
  if (depths.some((depth) => depth > 7)) throw new Refusal("damaged")
  const lists = [32, 33, 34].flatMap((kind) => {
    const own = units.filter((unit) => kindOf(unit) === kind)
    const content = own.flatMap((unit) => [two(unit.length), unit])
    return own.length === 0 ? [] : [join(Uint8Array.of(0x80 | kind), two(own.length), ...content)]
  })
  const kinds = new Set(units.map(kindOf)).size
  const data = join(
    Uint8Array.of(1),
    needs,
    // How far the picture could be split up among processors: it isn't said.
    two(0xf000),
    Uint8Array.of(0xfc, 0xfc | chroma, 0xf8 | depths[0], 0xf8 | depths[1]),
    two(0),
    Uint8Array.of((layers << 3) | ((setup[21] ?? 0) & 7), kinds),
    ...lists,
  )
  // Cameras differ in how they repeat the needs, but leave out what they don't fill in.
  const own = setup.subarray(6, 12)
  const isOdd = own.some((byte, index) => byte !== 0 && byte !== needs[index + 5])
  const isFilled = !isSame(setup.subarray(13, 21), data.subarray(13, 21))
  // Units of other kinds, or bytes behind them, make it longer.
  return { data, found: setup.length !== data.length, odd: isOdd || isFilled, size, cut }
}
