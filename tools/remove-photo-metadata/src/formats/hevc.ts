import { join, two, viewOf } from "../bytes.ts"

/**
 * The compressed picture consists of units. Some are messages beside the picture, in which encoders
 * leave their name and settings, and which can hold anything.
 */
const isMessage = (unit: Uint8Array): boolean => [39, 40].includes(((unit[0] ?? 0) >> 1) & 63)

/** Messages whose content only their maker knows. The others are about colors and the like. */
const isPrivate = (type: number): boolean => type === 4 || type === 5

/** Whether a unit is a message that isn't needed to show the picture. */
const isNote = (unit: Uint8Array): boolean => {
  if (!isMessage(unit)) return false
  let at = 2
  const number = (): number => {
    let value = 0
    while (unit[at] === 255) {
      value += 255
      at += 1
    }
    value += unit[at] ?? 0
    at += 1
    return value
  }
  // The last byte only marks the end.
  while (at < unit.length - 1) {
    if (isPrivate(number())) return true
    at += number()
  }
  return false
}

export type Cleaned = { data: Uint8Array; found: boolean }

/** The units of a picture, each after its length, which takes `size` bytes. */
export const cleanUnits = (data: Uint8Array, size: number): Cleaned => {
  const kept: Uint8Array[] = []
  let found = false
  let start = 0
  while (start < data.length) {
    const length = data.subarray(start, start + size).reduce((sum, byte) => sum * 256 + byte, 0)
    const end = start + size + length
    if (end > data.length) throw new RangeError("The HEIC is cut short.")
    if (isNote(data.subarray(start + size, end))) found = true
    else kept.push(data.subarray(start, end))
    start = end
  }
  return { data: found ? join(...kept) : data, found }
}

/** What a decoder needs to know first. It holds units too, sorted by kind. */
export const cleanSetup = (setup: Uint8Array): Cleaned & { size: number } => {
  const view = viewOf(setup)
  const size = (view.getUint8(21) & 3) + 1
  const lists: Uint8Array[] = []
  let found = false
  let at = 23
  for (let list = 0; list < view.getUint8(22); list += 1) {
    const kind = setup.subarray(at, at + 1)
    const count = view.getUint16(at + 1)
    at += 3
    const units: Uint8Array[] = []
    for (let index = 0; index < count; index += 1) {
      const end = at + 2 + view.getUint16(at)
      if (end > setup.length) throw new RangeError("The HEIC is cut short.")
      if (isNote(setup.subarray(at + 2, end))) found = true
      else units.push(setup.subarray(at, end))
      at = end
    }
    if (units.length > 0) lists.push(join(kind, two(units.length), ...units))
  }
  if (at < setup.length) found = true
  const data = join(setup.subarray(0, 22), Uint8Array.of(lists.length), ...lists)
  return { data: found ? data : setup, found, size }
}
