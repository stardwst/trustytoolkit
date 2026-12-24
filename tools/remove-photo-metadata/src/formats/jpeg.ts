import { find, isSame, join, latin, text, two } from "../bytes.ts"
import { onlyTurned } from "../exif.ts"
import { plain } from "../profile.ts"
import { Refusal, type Piece, type Split } from "../split.ts"

type Segment = { marker: number; data: Uint8Array; whole: Uint8Array }

/** Markers that stand alone, without a length and data. */
const isBare = (marker: number): boolean => marker === 1 || (marker >= 0xd0 && marker <= 0xd8)

/** The picture's own segments: its size, tables and pixels. */
const isPicture = (marker: number): boolean =>
  (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc8) || [0xda, 0xdb, 0xdc, 0xdd].includes(marker)

/** Tells the size of the picture. Without it there is none. */
const isFrame = (marker: number): boolean =>
  marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)

/** Where the pixels end: at the first marker that isn't part of them. */
const scanEnd = (bytes: Uint8Array, start: number): number => {
  let index = bytes.indexOf(0xff, start)
  while (index !== -1) {
    const next = bytes[index + 1] ?? 0
    if (next !== 0 && next !== 0xff && (next < 0xd0 || next > 0xd7)) return index
    index = bytes.indexOf(0xff, index + 1)
  }
  throw new RangeError("The JPG is cut short.")
}

/** The segments, whether anything lies between them, and what follows the picture's end. */
const read = (bytes: Uint8Array): { segments: Segment[]; loose: boolean; rest: Uint8Array } => {
  const segments: Segment[] = []
  let loose = false
  let index = 2
  for (;;) {
    // Browsers pass over what isn't part of a segment, so the picture does without it.
    if (bytes[index] !== 0xff) {
      const next = bytes.indexOf(0xff, index)
      if (next === -1) throw new RangeError("The JPG is cut short.")
      loose = true
      index = next
    }
    const marker = bytes[index + 1]
    if (marker === undefined) throw new RangeError("The JPG is cut short.")
    if (marker === 0xff) index += 1
    else if (marker === 0xd9) return { segments, loose, rest: bytes.subarray(index + 2) }
    else if (marker === 0 || isBare(marker)) {
      loose = true
      index += 2
    } else {
      const end = index + 2 + (((bytes[index + 2] ?? 0) << 8) | (bytes[index + 3] ?? 0))
      if (end > bytes.length || end < index + 4) throw new RangeError("The JPG is cut short.")
      const last = marker === 0xda ? scanEnd(bytes, end) : end
      segments.push({
        marker,
        data: bytes.subarray(index + 4, end),
        whole: bytes.subarray(index, last),
      })
      index = last
    }
  }
}

const marks = {
  jfif: "JFIF\0",
  exif: "Exif\0\0",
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

const segment = (marker: number, data: Uint8Array): Uint8Array =>
  join(Uint8Array.of(0xff, marker), two(data.length + 2), data)

/** The resolution and nothing else. A small picture may follow it. */
const jfifOf = (data: Uint8Array): Uint8Array => join(data.subarray(0, 12), two(0))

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
  const { segments, loose, rest } = read(bytes)
  if (!segments.some(({ marker }) => isFrame(marker))) throw new Refusal("damaged")
  if (!segments.some(({ marker }) => marker === 0xda)) throw new Refusal("damaged")

  const jfif = segments.find((part) => isMark(part, "jfif") && part.data.length >= 14)
  // Eleven bytes say how the colors were stored. Some programs add more.
  const adobe = segments.find((part) => isMark(part, "adobe") && part.data.length >= 12)
  // Browsers go by the first one.
  const exif = segments.find((part) => isMark(part, "exif"))
  const turned = exif && onlyTurned(exif.data)
  const own = profileIn(segments)
  const colors = own && plain(own)

  const heads = [
    ...(jfif ? [segment(markers.jfif, jfifOf(jfif.data))] : []),
    ...(turned ? [segment(markers.exif, turned)] : []),
    ...(colors ? profileSegments(colors.profile) : []),
    ...(adobe ? [segment(markers.adobe, adobe.data.subarray(0, 12))] : []),
  ]

  const removed: Piece[] = segments
    .filter(({ marker }) => !isPicture(marker))
    .flatMap((part): Piece[] => {
      if (part === jfif) return isSame(part.data, jfifOf(part.data)) ? [] : [{ kind: "thumbnail" }]
      if (part === adobe) return part.data.length === 12 ? [] : [{ kind: "other" }]
      if (part === exif && turned && isSame(part.data, turned)) return []
      if (isMark(part, "profile")) return colors ? [] : [{ kind: "other" }]
      return isMark(part, "more") ? [] : [describe(part)]
    })
  const more = segments.filter((part) => isMark(part, "more"))
  if (more.length > 0) {
    const data = join(...more.map((part) => part.data.subarray(moreStart)))
    removed.push({ kind: "xmp", data })
  }
  if (colors?.device !== undefined) removed.push({ kind: "profile", name: colors.device })
  if (loose) removed.push({ kind: "other" })
  removed.push(...describeRest(rest))

  return {
    parts: [
      Uint8Array.of(0xff, 0xd8),
      ...heads,
      ...segments.filter(({ marker }) => isPicture(marker)).map(({ whole }) => whole),
      Uint8Array.of(0xff, 0xd9),
    ],
    removed,
    kept: { turned: turned !== undefined, colors: colors !== undefined },
  }
}
