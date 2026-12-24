import { statedOrientation, upright } from "../../metadata.ts"
import { find, isSame, join, latin, text, two } from "../bytes.ts"
import { lookIn, onlyLook } from "../exif.ts"
import { plain } from "../profile.ts"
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

/** The resolution, if there is one. Without a unit, the numbers only say how wide a pixel is. */
const jfifOf = (data: Uint8Array): { data: Uint8Array; resolution: boolean } => {
  const [major = 1, minor = 1, unit = 0, ...numbers] = data.subarray(5, 12)
  const [across, down] = [0, 2].map((at) => ((numbers[at] ?? 0) << 8) | (numbers[at + 1] ?? 0))
  const isValid = unit <= 2 && Boolean(across) && Boolean(down)
  const resolution = isValid && (unit > 0 || across !== down)
  return {
    data: join(
      latin(marks.jfif),
      Uint8Array.of(1, major === 1 && minor <= 2 ? minor : 1, resolution ? unit : 0),
      resolution ? Uint8Array.from(numbers) : join(two(1), two(1)),
      two(0),
    ),
    resolution,
  }
}

/** How the colors were stored: as they are, or in one of two ways that take up less space. */
const adobeOf = (data: Uint8Array, count: number): Uint8Array => {
  const stored = data[11] === 0 ? 0 : count === 4 ? 2 : 1
  return join(latin(marks.adobe), two(100), two(0), two(0), Uint8Array.of(stored))
}

/** Long XMP is spread over several segments, each with 40 bytes about its place in the whole. */
const moreStart = marks.more.length + 40

/** The color profile, which may be spread over several segments. `undefined` if one is missing. */
const profileIn = (segments: readonly Segment[]): Uint8Array | undefined => {
  const start = marks.profile.length
  const parts = segments
    .filter((part) => isMark(part, "profile"))
    .toSorted((one, other) => (one.data[start] ?? 0) - (other.data[start] ?? 0))
  const isWhole = parts.every(
    ({ data }, index) => data[start] === index + 1 && data[start + 1] === parts.length,
  )
  return isWhole && parts.length > 0
    ? join(...parts.map(({ data }) => data.subarray(start + 2)))
    : undefined
}

/** As much of a profile as fits into a segment next to its name and place. */
const room = 65_533 - marks.profile.length - 2

const profileSegments = (profile: Uint8Array): Uint8Array[] => {
  const count = Math.ceil(profile.length / room)
  if (count > 255) throw new Refusal("damaged")
  return Array.from({ length: count }, (_, index) =>
    segment(
      markers.profile,
      join(
        latin(marks.profile),
        Uint8Array.of(index + 1, count),
        profile.subarray(index * room, (index + 1) * room),
      ),
    ),
  )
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
  const { parts, count, size, changed } = picture.finish()

  // Decoders go by the last one of these two.
  const jfif = heads.findLast((part) => isMark(part, "jfif") && part.data.length >= 14)
  const adobe = heads.findLast((part) => isMark(part, "adobe") && part.data.length >= 12)
  // Of several, the first that says how the picture is turned counts, as an empty one may be before it.
  const exifs = heads.filter((part) => isMark(part, "exif"))
  const exif =
    exifs.find(({ data }) => statedOrientation(data) !== undefined) ??
    exifs.find(({ data }) => onlyLook(data, size) !== undefined)
  const density = jfif && jfifOf(jfif.data)
  // Without a color there is nothing to say about how it was stored.
  const stored = adobe && count > 1 ? adobeOf(adobe.data, count) : undefined
  const turned = exif && onlyLook(exif.data, size)
  const look = exif && lookIn(exif.data, size)
  const own = profileIn(heads)
  const colors = own && plain(own)

  const removed: Piece[] = notes.flatMap((part): Piece[] => {
    if (part === jfif && density) {
      if (isSame(part.data, density.data)) return []
      return [{ kind: part.data.length > 14 ? "thumbnail" : "other" }]
    }
    if (part === adobe && stored && isSame(part.data, stored)) return []
    if (part === exif && turned && isSame(part.data, turned)) return []
    if (isMark(part, "profile") && heads.includes(part) && colors) return []
    return isMark(part, "more") ? [] : [describe(part)]
  })
  const more = notes.filter((part) => isMark(part, "more"))
  if (more.length > 0) {
    const data = join(...more.map((part) => part.data.subarray(moreStart)))
    removed.push({ kind: "xmp", data })
  }
  if (colors?.device !== undefined) removed.push({ kind: "profile", name: colors.device })
  else if (colors?.changed) removed.push({ kind: "other" })
  if (loose || changed) removed.push({ kind: "other" })
  removed.push(...describeRest(rest))

  return {
    parts: [
      Uint8Array.of(0xff, 0xd8),
      ...(density ? [segment(markers.jfif, density.data)] : []),
      ...(turned ? [segment(markers.exif, turned)] : []),
      ...(colors ? profileSegments(colors.profile) : []),
      ...(stored ? [segment(markers.adobe, stored)] : []),
      ...parts,
      Uint8Array.of(0xff, 0xd9),
    ],
    removed,
    kept: {
      turned: look !== undefined && look.orientation !== upright,
      colors: colors !== undefined,
      resolution: density?.resolution === true || look?.shown !== undefined,
      cropped: false,
    },
  }
}
