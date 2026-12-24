import { tiffIn, upright, type Orientation } from "../metadata.ts"
import { four, isSame, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"
import { Refusal } from "./split.ts"

/** One detail in EXIF data. Its list says what the number of its tag means. */
export type Entry = {
  list: "photo" | "camera" | "place" | "thumbnail"
  tag: number
  /** The text, if it is one. */
  text: string
  /** The numbers, if it has any. A fraction that divides by zero is `NaN`. */
  numbers: number[]
}

const prefix = latin("Exif\0\0")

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
 * The size that Chromium and Firefox show a JPG at, if its EXIF says that it has more pixels to the inch than
 * the usual 72. They only go by that if the size and the resolution say the same.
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
export type Look = {
  /** Browsers mostly agree on this. They don't about data that is wrong or that is there twice. */
  turned: Record<"chromium" | "firefox" | "webkit", Orientation>
  /** The size that Chromium shows it at, if that isn't the one of its pixels. */
  shown: Size | undefined
  /** Whether Firefox goes by the same block as Chromium, and so shows it at that size too. */
  shared: boolean
}

const orientationTag = 0x0112
/** A number that is no way up. WebKit looks no further once it finds one. */
const noWay = 9

/**
 * All that a block says about the way up, in order: a number from 1 to 8, or 0 for any other. It is
 * `undefined` if it isn't written as a single short number, as it has to be.
 */
const turnsIn = (block: Uint8Array): Turn[] =>
  rowsIn(block).filter(({ tag }) => tag === orientationTag)

type Turn = { value: number | undefined; whole: boolean }

const rowsIn = (block: Uint8Array): (Turn & { tag: number })[] => {
  const tiff = tiffIn(block)
  if (!isTiff(tiff)) return []
  const view = viewOf(tiff)
  const little = isLittle(tiff)
  const start = view.getUint32(4, little)
  if (start < 8 || start + 2 > tiff.length) return []
  // The last two bytes of a row only fill it up. Firefox does without them where the data ends.
  const count = Math.min(view.getUint16(start, little), Math.floor((tiff.length - start) / 12))
  return Array.from({ length: count }, (_, index) => start + 2 + index * 12).map((at) => {
    const isSingle = view.getUint16(at + 2, little) === 3 && view.getUint32(at + 4, little) === 1
    const value = view.getUint16(at + 8, little)
    const known = value <= 8 ? value : 0
    return {
      tag: view.getUint16(at, little),
      value: isSingle ? known : undefined,
      whole: at + 12 <= tiff.length,
    }
  })
}

const wayUp = (value: number | undefined): Orientation => (value || upright) as Orientation

/** Chromium takes the first number that makes sense. */
const byChromium = (block: Uint8Array): Orientation =>
  wayUp(turnsIn(block).find(({ value, whole }) => whole && value)?.value)

/** Firefox takes the last one, but stops at the first that makes no sense. */
const byFirefox = (block: Uint8Array): Orientation => {
  const turns = turnsIn(block)
  const wrong = turns.findIndex(({ value }) => !value)
  return wayUp(turns.slice(0, wrong === -1 ? undefined : wrong).at(-1)?.value)
}

/** WebKit takes the first one, even if it makes no sense. */
const byWebkit = (block: Uint8Array): number | undefined =>
  turnsIn(block).find(({ value, whole }) => whole && value !== undefined)?.value

/** The rows that the size is shown by: how dense the pixels are, and where to find out how many. */
const denseTags = new Set([0x011a, 0x011b, 0x0128, 0x8769])

/** Firefox reads no further than a way up that makes no sense, so it can miss the size behind that. */
const isCutShort = (block: Uint8Array): boolean => {
  const rows = rowsIn(block)
  const wrong = rows.findIndex(({ tag, value }) => tag === orientationTag && !value)
  return wrong !== -1 && rows.slice(wrong).some(({ tag }) => denseTags.has(tag))
}

/**
 * How browsers show a JPG with these blocks. They are all that has the marker of EXIF, whatever it
 * is. `size` is that of the pixels.
 */
export const lookOf = (blocks: readonly Uint8Array[], size?: Size): Look => {
  const [first] = blocks
  const named = blocks.filter((block) => text(block.subarray(0, 5)) === "Exif\0")
  // Chromium goes by the first block that isn't empty, and Firefox only by one that comes before any
  // other. WebKit goes on to the next until one says something about the way up.
  const own = named.find((block) => block.length > prefix.length)
  const isFirst = first !== undefined && isSame(first.subarray(0, prefix.length), prefix)
  const shown = own && size && shownSize(own, size)
  return {
    turned: {
      chromium: own ? byChromium(own) : upright,
      firefox: isFirst ? byFirefox(first) : upright,
      webkit: wayUp(named.map(byWebkit).find((value) => value !== undefined)),
    },
    shown,
    shared: shown !== undefined && isFirst && own === first && !isCutShort(first),
  }
}

const isAlike = (one: Look, other: Look): boolean =>
  one.turned.chromium === other.turned.chromium &&
  one.turned.firefox === other.turned.firefox &&
  one.turned.webkit === other.turned.webkit &&
  one.shared === other.shared &&
  one.shown?.width === other.shown?.width &&
  one.shown?.height === other.shown?.height

export const isTurned = ({ turned }: Look): boolean =>
  Object.values(turned).some((value) => value !== upright)

const writeBlock = (turns: readonly number[], shown?: Size, size?: Size): Bytes => {
  const turned = turns.map((value): Field => ({ tag: orientationTag, type: 3, value: two(value) }))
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
  return join(
    prefix,
    latin("MM\0*"),
    four(8),
    writeList([...turned, ...dense(inner)], 8),
    ...(shown ? [writeList(pixels, inner)] : []),
  )
}

/** What a block has to say about the way up, so that each browser takes from it what it did before. */
const turnsFor = ({ chromium, firefox, webkit }: Look["turned"]): number[] => {
  if (webkit === upright && chromium !== upright) return [noWay, chromium]
  if (chromium !== firefox) return [chromium, firefox]
  return chromium === upright ? [] : [chromium]
}

/**
 * Blocks for a JPG that say how the picture is shown, and nothing else. There are none if that is as
 * usual, and rarely more than one.
 */
export const writeLook = (look: Look, size?: Size): Bytes[] => {
  const { turned, shown, shared } = look
  // Firefox looks no further than an empty block, and the others pass over it.
  const isHidden = shown !== undefined && !shared
  const first = isHidden ? [prefix] : []
  const own = turnsFor(isHidden ? { ...turned, firefox: turned.chromium } : turned)
  // WebKit alone goes on to a second block.
  const later = turned.chromium === upright && turned.webkit !== upright ? [turned.webkit] : []
  if (own.length + later.length === 0 && shown === undefined) return []
  const blocks = [
    ...first,
    writeBlock(own, shown, size),
    ...later.map((value) => writeBlock([value])),
  ]
  if (!isAlike(lookOf(blocks, size), look)) throw new Refusal("damaged", { unclear: true })
  return blocks
}

/**
 * The same for a PNG or WebP, which has a single block, without the name that a JPG puts in front. If
 * it is there anyway, no browser goes by the block, but this site does, so it stays.
 */
export const onlyLook = (data: Uint8Array): Bytes | undefined => {
  const tiff = tiffIn(data)
  const [block] = writeLook(lookOf([join(prefix, tiff)]))
  return tiff === data ? block?.subarray(prefix.length) : block
}
