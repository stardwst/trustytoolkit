import { find, isSame, join, latin, text, two, viewOf } from "../bytes.ts"
import { isTurned, lookOf, writeLook } from "../exif.ts"
import { plain, spaceOf, type Use } from "../profile.ts"
import { usualResolution } from "../resolution.ts"
import { Refusal, type Piece, type Split } from "../split.ts"
import { createPicture, segment, type Picture, type Scan } from "./jpegPicture.ts"

type Segment = { marker: number; data: Uint8Array }

/** Markers that stand alone, without a length and data. */
const isBare = (marker: number): boolean => marker <= 1 || (marker >= 0xd0 && marker <= 0xd8)

/** The picture's own segments: its size, tables and pixels. */
const isPicture = (marker: number): boolean =>
  (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc8 && marker !== 0xcc) ||
  [0xda, 0xdb, 0xdd].includes(marker)

const isRestart = (marker: number): boolean => marker >= 0xd0 && marker <= 0xd7

/** A photo of 250 million pixels has fewer, even if each row of blocks starts afresh many times. */
const mostPieces = 5_000_000

/** Real photos have fewer than a hundred. */
const mostNotes = 10_000

/**
 * The pixels that start here, up to the first marker that isn't among them. Marks for a fresh start
 * are counted from 0 to 7, over and over. A decoder that finds another one has lost its way, and so
 * would this.
 */
const readScan = (bytes: Uint8Array, start: number): { scan: Scan; end: number } => {
  const scan: Uint8Array[] = []
  let pieces: Uint8Array[] = []
  let count = 0
  let from = start
  const take = (end: number) => {
    if (end > from) pieces.push(bytes.subarray(from, end))
    count += 1
    if (count > mostPieces) throw new Refusal("damaged")
  }
  const finish = () => {
    const [only = new Uint8Array()] = pieces
    scan.push(pieces.length > 1 ? join(...pieces) : only)
    pieces = []
  }
  let index = bytes.indexOf(0xff, start)
  while (index !== -1) {
    const next = bytes[index + 1] ?? 0
    if (next === 0) index = bytes.indexOf(0xff, index + 2)
    else if (next === 0xff) {
      // Some cameras fill up the space before a marker with these.
      take(index)
      while (bytes[index + 1] === 0xff) index += 1
      from = index
    } else if (isRestart(next)) {
      if (next !== 0xd0 + (scan.length % 8)) throw new Refusal("damaged")
      take(index)
      finish()
      from = index + 2
      index = bytes.indexOf(0xff, from)
    } else {
      take(index)
      finish()
      // Nothing starts afresh at the very end.
      while (scan.length > 1 && scan.at(-1)?.length === 0) scan.pop()
      return { scan, end: index }
    }
  }
  throw new RangeError("The JPG is cut short.")
}

type Parts = {
  /** The notes before the first pixels. Browsers go by nothing that comes later. */
  heads: Segment[]
  /** All notes, in their order. */
  notes: Segment[]
  picture: Picture
  loose: boolean
  rest: Uint8Array
}

const read = (bytes: Uint8Array): Parts => {
  const heads: Segment[] = []
  const notes: Segment[] = []
  const picture = createPicture()
  let loose = false
  let hasPixels = false
  let index = 2
  // Browsers pass over what isn't part of a segment. Among the pixels, though, it means that some of
  // them are damaged: a browser may find its way again there, and this would lose what comes next.
  const pass = () => {
    if (hasPixels) throw new Refusal("damaged")
    loose = true
  }
  for (;;) {
    if (bytes[index] !== 0xff) {
      pass()
      index = bytes.indexOf(0xff, index)
      if (index === -1) throw new RangeError("The JPG is cut short.")
    }
    const marker = bytes[index + 1]
    if (marker === undefined) throw new RangeError("The JPG is cut short.")
    if (marker === 0xff) index += 1
    else if (marker === 0xd9) {
      return { heads, notes, picture, loose, rest: bytes.subarray(index + 2) }
    } else if (isBare(marker)) {
      pass()
      index += 2
    } else {
      const end = index + 2 + (((bytes[index + 2] ?? 0) << 8) | (bytes[index + 3] ?? 0))
      if (end > bytes.length || end < index + 4) throw new RangeError("The JPG is cut short.")
      const part = { marker, data: bytes.subarray(index + 4, end) }
      index = end
      if (marker === 0xda) {
        const { scan, end: last } = readScan(bytes, end)
        picture.scan(part.data, scan)
        hasPixels = true
        index = last
      } else if (isPicture(marker)) picture.add(marker, part.data)
      else {
        notes.push(part)
        if (notes.length > mostNotes) throw new Refusal("damaged")
        if (!hasPixels) heads.push(part)
      }
    }
  }
}

const marks = {
  jfif: "JFIF\0",
  exif: "Exif\0",
  profile: "ICC_PROFILE\0",
  adobe: "Adobe",
  xmp: "http://ns.adobe.com/xap/1.0/\0",
  more: "http://ns.adobe.com/xmp/extension/\0",
  photoshop: "Photoshop 3.0\0",
}

type Mark = keyof typeof marks

const markers: Record<Mark, number> = {
  jfif: 0xe0,
  exif: 0xe1,
  xmp: 0xe1,
  more: 0xe1,
  profile: 0xe2,
  photoshop: 0xed,
  adobe: 0xee,
}

const isMark = ({ marker, data }: Segment, mark: Mark): boolean =>
  marker === markers[mark] && text(data.subarray(0, marks[mark].length)) === marks[mark]

/** The first note of a JPG, with a usual resolution if there is one. */
const jfifOf = (data: Uint8Array): { data: Uint8Array; resolution: boolean; same: boolean } => {
  const [major = 1, minor = 1, unit = 0, ...numbers] = data.subarray(5, 12)
  const [across = 0, down = 0] = [0, 2].map(
    (at) => ((numbers[at] ?? 0) << 8) | (numbers[at + 1] ?? 0),
  )
  // Without a unit, it only says whether pixels are square.
  const found =
    unit === 1 || unit === 2 ? usualResolution(across, down, unit === 2 ? 2.54 : 1) : undefined
  const about = found
    ? join(Uint8Array.of(1), two(found.value), two(found.value))
    : Uint8Array.of(0, 0, 1, 0, 1)
  const start = join(latin(marks.jfif), Uint8Array.of(1, major === 1 && minor <= 2 ? minor : 1))
  const result = join(start, about, two(0))
  const isSquare = unit === 0 && across === down && across > 0
  const before = join(data.subarray(0, 7), about, data.subarray(12))
  return {
    data: result,
    resolution: found !== undefined,
    same: (found?.same || isSquare) && isSame(before, result),
  }
}

/** How the colors were stored: as they are, or in one of two ways that take up less space. */
const adobeOf = (data: Uint8Array, count: number): Uint8Array => {
  const stored = data[11] === 0 ? 0 : count === 4 ? 2 : 1
  return join(latin(marks.adobe), two(100), two(0), two(0), Uint8Array.of(stored))
}

/** Long XMP is spread over several segments, each with 40 bytes about its place in the whole. */
const moreStart = marks.more.length + 40

/** A piece of a color profile, which says of how many it is the which. The first is 1. */
type Part = { index: number; count: number; data: Uint8Array }

const partsIn = (segments: readonly Segment[]): Part[] => {
  const start = marks.profile.length
  return segments
    .filter((part) => isMark(part, "profile") && part.data.length >= start + 2)
    .map(({ data }) => ({
      index: data[start] ?? 0,
      count: data[start + 1] ?? 0,
      data: data.subarray(start + 2),
    }))
}

const isPlaced = ({ index, count }: Part): boolean => index >= 1 && index <= count

const inOrder = (found: ReadonlyMap<number, Uint8Array>): Uint8Array =>
  join(...[...found].toSorted(([one], [other]) => one - other).map(([, data]) => data))

/** Chromium passes over empty parts, and stops as soon as it has them all. */
const byChromium = (parts: readonly Part[]): Uint8Array | undefined => {
  const found = new Map<number, Uint8Array>()
  const filled = parts.filter(({ data }) => data.length > 0)
  const total = filled[0]?.count
  for (const part of filled) {
    if (!isPlaced(part) || part.count !== total || found.has(part.index)) return undefined
    found.set(part.index, part.data)
    if (found.size === total) return inOrder(found)
  }
  return undefined
}

/** Firefox needs each part once, and no other. */
const byFirefox = (parts: readonly Part[]): Uint8Array | undefined => {
  const found = new Map(parts.map(({ index, data }) => [index, data]))
  const isWhole = parts.every((part) => isPlaced(part) && part.count === parts.length)
  return isWhole && parts.length > 0 && found.size === parts.length ? inOrder(found) : undefined
}

/** WebKit takes all parts as they come, however many there should be. */
const byWebkit = (parts: readonly Part[]): Uint8Array | undefined => {
  const whole =
    parts.length > 0 && parts.every(isPlaced) ? join(...parts.map(({ data }) => data)) : undefined
  // If they come in another order, it starts with something else than a profile.
  return whole && text(whole.subarray(36, 40)) === "acsp" ? whole : undefined
}

/** Which browsers find a color profile in its parts. */
type Finders = { chromium: boolean; firefox: boolean; webkit: boolean }

/** The color profile, and who finds it. They mostly all do, unless its parts are miscounted. */
const profileIn = (segments: readonly Segment[]): { data: Uint8Array; by: Finders } | undefined => {
  const parts = partsIn(segments)
  const usual = byFirefox(parts)
  const [chromium, webkit] = [byChromium(parts), byWebkit(parts)]
  const data = chromium ?? usual ?? webkit
  if (data === undefined) return undefined
  // What comes behind its end doesn't matter.
  const isEnd = webkit && data.length >= 4 && viewOf(data).getUint32(0) === data.length
  const other = isEnd ? webkit.subarray(0, data.length) : webkit
  if (other && !isSame(other, data)) throw new Refusal("damaged")
  return {
    data,
    by: {
      chromium: chromium !== undefined,
      firefox: usual !== undefined,
      webkit: webkit !== undefined,
    },
  }
}

/** As much of a profile as fits into a segment next to its name and place. */
const room = 65_533 - marks.profile.length - 2

/** Parts of a color profile that are miscounted in a way that only these browsers find it. */
const writeProfile = (profile: Uint8Array, by: Finders): Uint8Array[] => {
  // WebKit doesn't put them in order. The others do.
  const isTurnedAround = !by.webkit && by.firefox
  const count = Math.max(isTurnedAround ? 2 : 1, Math.ceil(profile.length / room))
  const size = isTurnedAround ? Math.ceil(profile.length / count) : room
  // Chromium passes over an empty part, so it waits for the last one if that is empty.
  const total = by.chromium ? count : count + 1
  if (total > 255) throw new Refusal("damaged")
  const part = (index: number, data: Uint8Array) =>
    join(latin(marks.profile), Uint8Array.of(index, total), data)
  const parts = Array.from({ length: count }, (_, index) =>
    part(index + 1, profile.subarray(index * size, (index + 1) * size)),
  )
  const none = new Uint8Array()
  if (isTurnedAround) parts.reverse()
  if (!by.chromium && by.firefox) parts.push(part(total, none))
  // Firefox takes none of them if there is one twice, and WebKit if one has a number too high.
  if (by.chromium && !by.firefox) parts.push(part(by.webkit ? 1 : total + 1, none))
  return parts
}

/**
 * What browsers do with a color profile, by how many numbers a color of the picture has. They pass
 * over one for another kind of numbers. But next to gray, it makes some take the pixels otherwise.
 */
const useOf = (space: string, count: number): Use | undefined => {
  if (count === 1) return space === "RGB " || space === "GRAY" ? "read" : "there"
  const isRead = space === "RGB " || (count === 4 && space === "CMYK")
  return isRead ? "read" : undefined
}

const isEmpty = (bytes: Uint8Array): boolean => bytes.every((byte) => byte === 0)

/** What phones and programs put behind a picture: more pictures, a video, or what was there before. */
const describeRest = (rest: Uint8Array): Piece[] => {
  if (rest.length === 0) return []
  if (isEmpty(rest)) return [{ kind: "other" }]
  const picture = find(rest, "\u00ff\u00d8\u00ff")
  const pieces: Piece[] = [
    ...(picture === -1 ? [] : [{ kind: "attached" as const, data: rest.subarray(picture) }]),
    ...(find(rest, "ftyp") === -1 ? [] : [{ kind: "video" as const }]),
  ]
  return pieces.length === 0 ? [{ kind: "leftover" }] : pieces
}

const describe = (part: Segment): Piece => {
  const { marker, data } = part
  const after = (mark: Mark) => data.subarray(marks[mark].length)
  if (isMark(part, "exif")) return { kind: "exif", data }
  if (isMark(part, "xmp")) return { kind: "xmp", data: after("xmp") }
  if (isMark(part, "photoshop")) return { kind: "photoshop", data: after("photoshop") }
  if (marker === 0xfe) return { kind: "comment" }
  if (marker === 0xe0 && text(data.subarray(0, 5)) === "JFXX\0") return { kind: "thumbnail" }
  if (marker === 0xeb && find(data, "c2pa") !== -1) return { kind: "credentials" }
  return { kind: "other" }
}

export const splitJpeg = (bytes: Uint8Array): Split => {
  const { heads, notes, picture, loose, rest } = read(bytes)
  const { parts: pixels, count, size, changed } = picture.finish()

  // Decoders go by the last one of these two.
  const jfif = heads.findLast((part) => isMark(part, "jfif") && part.data.length >= 14)
  const adobe = heads.findLast((part) => isMark(part, "adobe") && part.data.length >= 12)
  const noted = heads.filter(({ marker }) => marker === markers.exif)
  const look = lookOf(
    noted.map(({ data }) => data),
    size,
  )
  const blocks = writeLook(look, size)
  const density = jfif && jfifOf(jfif.data)
  // Without a color there is nothing to say about how it was stored.
  const stored = adobe && count > 1 ? adobeOf(adobe.data, count) : undefined
  const own = profileIn(heads)
  const use = own && useOf(spaceOf(own.data), count)
  const colors = own && use && plain(own.data, use)
  const profiles = own && colors ? writeProfile(colors.profile, own.by) : []

  const removed: Piece[] = notes.flatMap((part): Piece[] => {
    if (part === jfif && density) {
      if (density.same) return []
      return [{ kind: part.data.length > 14 ? "thumbnail" : "other" }]
    }
    if (part === adobe && stored && isSame(part.data, stored)) return []
    const block = blocks[noted.indexOf(part)]
    if (block && isSame(part.data, block)) return []
    if (isMark(part, "profile") && heads.includes(part) && colors) return []
    return isMark(part, "more") ? [] : [describe(part)]
  })
  const more = notes.filter((part) => isMark(part, "more"))
  if (more.length > 0) {
    const data = join(...more.map((part) => part.data.subarray(moreStart)))
    removed.push({ kind: "xmp", data })
  }
  const parts = partsIn(heads)
  const isMore = own && parts.reduce((sum, { data }) => sum + data.length, 0) > own.data.length
  if (colors?.device !== undefined) removed.push({ kind: "profile", name: colors.device })
  else if (colors?.changed || (colors && isMore)) removed.push({ kind: "other" })
  if (loose || changed) removed.push({ kind: "other" })
  removed.push(...describeRest(rest))

  return {
    parts: [
      Uint8Array.of(0xff, 0xd8),
      ...(density ? [segment(markers.jfif, density.data)] : []),
      ...blocks.map((block) => segment(markers.exif, block)),
      ...profiles.map((part) => segment(markers.profile, part)),
      ...(stored ? [segment(markers.adobe, stored)] : []),
      ...pixels,
      Uint8Array.of(0xff, 0xd9),
    ],
    removed,
    kept: {
      turned: isTurned(look),
      colors: colors !== undefined,
      resolution: density?.resolution === true || look.shown !== undefined,
      cropped: false,
      veiled: false,
    },
  }
}
