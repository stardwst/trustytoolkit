import { join, latin, text, viewOf, type Bytes } from "./bytes.ts"

/** One detail in EXIF data. Its list says what the number of its tag means. */
export type Entry = {
  list: "photo" | "camera" | "place" | "thumbnail"
  tag: number
  /** The text, if it is one. */
  text: string
  /** The numbers, if it has any. A fraction that divides by zero is `NaN`. */
  numbers: number[]
}

const prefix = "Exif\0\0"

const hasPrefix = (data: Uint8Array): boolean => text(data.subarray(0, 6)) === prefix

const bodyOf = (data: Uint8Array): Uint8Array => (hasPrefix(data) ? data.subarray(6) : data)

const isLittle = (tiff: Uint8Array): boolean => tiff[0] === 0x49

/** Whether this is laid out as EXIF is: as a TIFF file, in either byte order. */
const isTiff = (tiff: Uint8Array): boolean =>
  tiff.length >= 8 && ["II*\0", "MM\0*"].includes(text(tiff.subarray(0, 4)))

const sizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }

type Raw = { tag: number; type: number; count: number; data: Uint8Array }

/** The entries of one list, and where the next one starts. Stops where the data ends. */
const listAt = (tiff: Uint8Array, start: number): { entries: Raw[]; next: number } => {
  const view = viewOf(tiff)
  const little = isLittle(tiff)
  if (start < 8 || start + 2 > tiff.length) return { entries: [], next: 0 }
  const count = view.getUint16(start, little)
  const end = start + 2 + count * 12
  const entries: Raw[] = []
  for (let at = start + 2; at < end && at + 12 <= tiff.length; at += 12) {
    const type = view.getUint16(at + 2, little)
    const amount = view.getUint32(at + 4, little)
    const size = (sizes[type] ?? 0) * amount
    const from = size > 4 ? view.getUint32(at + 8, little) : at + 8
    const data = tiff.subarray(from, from + size)
    entries.push({ tag: view.getUint16(at, little), type, count: amount, data })
  }
  return { entries, next: end + 4 <= tiff.length ? view.getUint32(end, little) : 0 }
}

/** More numbers than any detail has that is looked at here. */
const most = 8

const numbersOf = ({ type, count, data }: Raw, little: boolean): number[] => {
  const view = viewOf(data)
  const size = sizes[type] ?? 0
  if (size === 0 || type === 2 || type === 7) return []
  const amount = Math.min(count, most, Math.floor(data.length / size))
  return Array.from({ length: amount }, (_, index) => {
    const at = index * size
    if (size === 1) return view.getUint8(at)
    if (size === 2) return view.getUint16(at, little)
    if (type === 4) return view.getUint32(at, little)
    if (type === 9) return view.getInt32(at, little)
    return type === 5
      ? view.getUint32(at, little) / view.getUint32(at + 4, little)
      : view.getInt32(at, little) / view.getInt32(at + 4, little)
  })
}

const utf8 = new TextDecoder()
const utf16 = new TextDecoder("utf-16le")

/** Windows writes its own details, such as its comment, with two bytes to a letter. */
const isWide = (tag: number): boolean => tag >= 0x9c9b && tag <= 0x9c9f

/** A comment starts with eight bytes that say how it is written. */
const comment = 0x9286

const textOf = ({ tag, type, data }: Raw): string => {
  if (isWide(tag)) return utf16.decode(data)
  if (tag === comment) return utf8.decode(data.subarray(8))
  return type === 2 ? utf8.decode(data) : ""
}

/** Points to the list of what the camera noted, and to that of where it was. */
const pointers: Record<number, Entry["list"]> = { 0x8769: "camera", 0x8825: "place" }

/** The details in EXIF data. Damaged data gives those that can still be read. */
export const readExif = (data: Uint8Array): Entry[] => {
  const tiff = bodyOf(data)
  if (!isTiff(tiff)) return []
  const little = isLittle(tiff)
  const read = (start: number, list: Entry["list"]) => {
    const { entries, next } = listAt(tiff, start)
    return {
      next,
      entries: entries.flatMap((raw): Entry[] => {
        const entry = { list, tag: raw.tag, text: textOf(raw), numbers: numbersOf(raw, little) }
        const inner = list === "photo" ? pointers[raw.tag] : undefined
        return inner === undefined ? [entry] : read(entry.numbers[0] ?? 0, inner).entries
      }),
    }
  }
  const { entries, next } = read(viewOf(tiff).getUint32(4, little), "photo")
  return [...entries, ...read(next, "thumbnail").entries]
}

/** The small picture inside EXIF data, which may have details of its own. */
export const thumbnailIn = (data: Uint8Array): Uint8Array | undefined => {
  const thumbnail = readExif(data).filter(({ list }) => list === "thumbnail")
  const numberOf = (wanted: number) => thumbnail.find(({ tag }) => tag === wanted)?.numbers[0]
  const start = numberOf(0x0201)
  const size = numberOf(0x0202)
  if (start === undefined || size === undefined || size === 0) return undefined
  return bodyOf(data).subarray(start, start + size)
}

export const upright = 1

const orientationTag = 0x0112

/**
 * How the camera was held: a number from 1, upright, to 8. Only the form that browsers go by counts,
 * so that a picture they show as it is doesn't get turned by leaving out the rest.
 */
export const orientationOf = (data: Uint8Array): number => {
  const tiff = bodyOf(data)
  if (!isTiff(tiff)) return upright
  const little = isLittle(tiff)
  const { entries } = listAt(tiff, viewOf(tiff).getUint32(4, little))
  const entry = entries.find(({ tag }) => tag === orientationTag)
  if (entry === undefined || entry.type !== 3 || entry.count !== 1) return upright
  const [value = upright] = numbersOf(entry, little)
  return value >= 1 && value <= 8 ? value : upright
}

/**
 * EXIF data that says how the picture is turned, and nothing else. `undefined` if it is upright.
 * It starts the way the original did, as browsers differ in what they accept.
 */
export const onlyTurned = (data: Uint8Array): Bytes | undefined => {
  const orientation = orientationOf(data)
  if (orientation === upright) return undefined
  const tiff = new Uint8Array(26)
  const view = viewOf(tiff)
  view.setUint32(0, 0x4d4d002a)
  view.setUint32(4, 8)
  view.setUint16(8, 1)
  view.setUint16(10, orientationTag)
  view.setUint16(12, 3)
  view.setUint32(14, 1)
  view.setUint16(18, orientation)
  return join(hasPrefix(data) ? latin(prefix) : new Uint8Array(), tiff)
}
