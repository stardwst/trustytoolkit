import { orientationOf, tiffIn, upright, type Orientation } from "../metadata.ts"
import { four, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"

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
/** Chromium and WebKit go by data that starts like this, and Firefox doesn't. */
const oddPrefix = "Exif\0\u00ff"

const isLittle = (tiff: Uint8Array): boolean => tiff[0] === 0x49

/** Whether this is laid out as EXIF is: as a TIFF file, in either byte order. */
const isTiff = (tiff: Uint8Array): boolean =>
  tiff.length >= 8 && ["II*\0", "MM\0*"].includes(text(tiff.subarray(0, 4)))

const sizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }

type Raw = { tag: number; type: number; count: number; data: Uint8Array }

/**
 * More details than any camera notes in one list, and more text than the page shows of one. A file
 * can claim to have far more, all in the same place, which would take minutes to read.
 */
const mostEntries = 500
const mostText = 2000

/** The entries of one list, and where the next one starts. Stops where the data ends. */
const listAt = (tiff: Uint8Array, start: number): { entries: Raw[]; next: number } => {
  const view = viewOf(tiff)
  const little = isLittle(tiff)
  if (start < 8 || start + 2 > tiff.length) return { entries: [], next: 0 }
  const count = view.getUint16(start, little)
  const end = start + 2 + count * 12
  const entries: Raw[] = []
  const last = Math.min(end, start + 2 + mostEntries * 12)
  for (let at = start + 2; at < last && at + 12 <= tiff.length; at += 12) {
    const type = view.getUint16(at + 2, little)
    const amount = view.getUint32(at + 4, little)
    const size = (sizes[type] ?? 0) * amount
    const from = size > 4 ? view.getUint32(at + 8, little) : at + 8
    const data = tiff.subarray(from, from + Math.min(size, mostText))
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
  const tiff = tiffIn(data)
  if (!isTiff(tiff)) return []
  const little = isLittle(tiff)
  // A list can point to itself, or to one that was read before.
  const seen = new Set<number>()
  const read = (start: number, list: Entry["list"]): { entries: Entry[]; next: number } => {
    if (seen.has(start)) return { entries: [], next: 0 }
    seen.add(start)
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
  return tiffIn(data).subarray(start, start + size)
}

export type Size = { width: number; height: number }

/**
 * The size that Chromium shows a JPG at, if its EXIF says that it has more pixels to the inch than
 * the usual 72. It only goes by that if the size and the resolution say the same.
 */
const shownSize = (data: Uint8Array, { width, height }: Size): Size | undefined => {
  const entries = readExif(data)
  const numberOf = (list: Entry["list"], wanted: number): number =>
    entries.find((entry) => entry.list === list && entry.tag === wanted)?.numbers[0] ?? 0
  const shown = { width: numberOf("camera", 0xa002), height: numberOf("camera", 0xa003) }
  const [across, down] = [numberOf("photo", 0x011a), numberOf("photo", 0x011b)]
  const agrees =
    numberOf("photo", 0x0128) === 2 &&
    Math.round((width * 72) / across) === shown.width &&
    Math.round((height * 72) / down) === shown.height
  const isUsual = shown.width === width && shown.height === height
  return agrees && !isUsual && shown.width > 0 && shown.height > 0 ? shown : undefined
}

type Field = { tag: number; type: 3 | 4 | 5; value: Uint8Array }

/** One list of a TIFF file, with the values that are too long for it right behind. */
const writeList = (fields: readonly Field[], start: number): Bytes => {
  let end = start + 2 + fields.length * 12 + 4
  const rows = fields.map(({ tag, type, value }) => {
    const isLong = value.length > 4
    const place = isLong ? four(end) : join(value, new Uint8Array(4 - value.length))
    if (isLong) end += value.length
    return join(two(tag), two(type), four(1), place)
  })
  const long = fields.filter(({ value }) => value.length > 4).map(({ value }) => value)
  return join(two(fields.length), ...rows, four(0), ...long)
}

/** The way that a picture is shown, as far as its EXIF data has a say in it. */
export type Look = { orientation: Orientation; shown: Size | undefined }

/** `size` is that of a JPG's pixels. No browser goes by the resolution in the EXIF of the others. */
export const lookIn = (data: Uint8Array, size?: Size): Look => ({
  orientation: orientationOf(data),
  shown: size && shownSize(data, size),
})

/**
 * EXIF data that says how the picture is shown, and nothing else. `undefined` if that is as usual.
 * It starts the way the original did, as browsers differ in what they accept.
 */
export const onlyLook = (data: Uint8Array, size?: Size): Bytes | undefined => {
  const { orientation, shown } = lookIn(data, size)
  if (orientation === upright && shown === undefined) return undefined
  const turned: Field[] =
    orientation === upright ? [] : [{ tag: 0x0112, type: 3, value: two(orientation) }]
  const pixels: Field[] = shown
    ? [
        { tag: 0xa002, type: 4, value: four(shown.width) },
        { tag: 0xa003, type: 4, value: four(shown.height) },
      ]
    : []
  const dense = (inner: number): Field[] =>
    size && shown
      ? [
          { tag: 0x011a, type: 5, value: join(four(size.width * 72), four(shown.width)) },
          { tag: 0x011b, type: 5, value: join(four(size.height * 72), four(shown.height)) },
          { tag: 0x0128, type: 3, value: two(2) },
          { tag: 0x8769, type: 4, value: four(inner) },
        ]
      : []
  const inner = 8 + writeList([...turned, ...dense(0)], 8).length
  const tiff = join(
    latin("MM\0*"),
    four(8),
    writeList([...turned, ...dense(inner)], 8),
    ...(shown ? [writeList(pixels, inner)] : []),
  )
  const isNamed = tiffIn(data) !== data
  return isNamed ? join(latin(data[5] === 0 ? prefix : oddPrefix), tiff) : tiff
}
