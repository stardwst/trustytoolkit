import { find, text, viewOf } from "./bytes.ts"
import { readExif, thumbnailIn, type Entry } from "./exif.ts"
import type { Piece, Plain } from "./split.ts"

/** What people get to know about a photo, in the order in which they see it. */
export const types = [
  "location",
  "date",
  "camera",
  "lens",
  "serial",
  "person",
  "text",
  "software",
  "history",
  "credentials",
  "settings",
  "maker",
  "profile",
  "thumbnail",
  "picture",
  "video",
  "depth",
  "gain",
  "leftover",
  "other",
] as const

export type FindingType = (typeof types)[number]

/** One kind of detail. `values` is empty if all there is to say is that it is there. */
export type Finding = { type: FindingType; values: string[] }

type Hint = { type: FindingType; value?: string }

const longest = 80

/** Text from a file as one short line. Letters that can't be seen could change how it reads. */
const tidy = (value: string): string => {
  const line = value
    .replaceAll(/[\p{Cc}\p{Cf}\uFFFD]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
  return line.length > longest ? `${line.slice(0, longest).trim()}…` : line
}

const hint = (type: FindingType, value = ""): Hint => ({ type, value: tidy(value) })

/** `2024:05:03 14:05:09`, as cameras write it, or the form that XMP uses. Both without a zone. */
const dated = (value: string): Hint[] => {
  const [, year, month, day, time] =
    /^(\d{4})[:-](\d\d)[:-](\d\d)(?:[ T](\d\d:\d\d))?/.exec(value) ?? []
  if (year === undefined || year === "0000") return []
  const date = `${year}-${month}-${day}T${time ?? "00:00"}:00Z`
  return [Number.isNaN(Date.parse(date)) ? hint("date") : { type: "date", value: date }]
}

/** Degrees, minutes and seconds as one number, which is negative in the south and west. */
const degrees = (numbers: readonly number[], side: string): number => {
  const [whole = Number.NaN, minutes = 0, seconds = 0] = numbers
  const value = whole + minutes / 60 + seconds / 3600
  return /^[SW]/i.test(side) ? -value : value
}

/** As maps take it. Four digits are exact to about ten meters. */
const placeOf = (entries: readonly Entry[]): Hint[] => {
  const place = entries.filter(({ list }) => list === "place")
  const entryOf = (tag: number) => place.find((entry) => entry.tag === tag)
  const latitude = degrees(entryOf(2)?.numbers ?? [], entryOf(1)?.text ?? "")
  const longitude = degrees(entryOf(4)?.numbers ?? [], entryOf(3)?.text ?? "")
  // Cameras without a signal leave the numbers empty.
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return [hint("location", `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`)]
  }
  // The name of an area, or the place that the camera pointed at.
  const isNamed = place.some(({ tag, text: value }) => tag === 0x1c && value.trim() !== "")
  const isAimed = Number.isFinite(entryOf(0x14)?.numbers[0])
  return isNamed || isAimed ? [hint("location")] : []
}

const cameraOf = (make: string, model: string): Hint[] => {
  const [maker, name] = [tidy(make), tidy(model)]
  if (maker === "" && name === "") return []
  // Some say who made it twice: `Canon`, `Canon EOS R6`.
  return [
    hint("camera", name.toLowerCase().startsWith(maker.toLowerCase()) ? name : `${maker} ${name}`),
  ]
}

/** The tags that hold a text, by what it is about. */
const texts: Record<number, FindingType> = {
  0x010e: "text",
  0x0131: "software",
  0x000b: "software",
  0x013b: "person",
  0x8298: "person",
  0xa430: "person",
  0xa431: "serial",
  0xa435: "serial",
  0xc62f: "serial",
  0xa434: "lens",
  0x9286: "text",
  0x9c9b: "text",
  0x9c9c: "text",
  0x9c9d: "person",
  0x9c9e: "text",
  0x9c9f: "text",
}

/** The date of the photo comes before that of its last change. */
const dates = [0x9003, 0x9004, 0x0132]

/** Exposure, aperture, sensitivity and focal length. */
const settings = new Set([0x829a, 0x829d, 0x8827, 0x9201, 0x9202, 0x920a, 0xa405])

const makerNote = 0x927c

/** Kinds of which the page only says that they are there. */
const quiet = new Set<FindingType>(["text", "serial"])

const fromExif = (data: Uint8Array): Hint[] => {
  const entries = readExif(data)
  const main = entries.filter(({ list }) => list !== "thumbnail" && list !== "place")
  const textOf = (tag: number) => main.find((entry) => entry.tag === tag)?.text ?? ""
  const thumbnail = thumbnailIn(data)
  return [
    ...placeOf(entries),
    ...dates.flatMap((tag) => dated(textOf(tag))),
    ...entries
      .filter(({ list, tag }) => list === "place" && tag === 0x1d)
      .flatMap((entry) => dated(entry.text)),
    ...cameraOf(textOf(0x010f), textOf(0x0110)),
    ...main.flatMap(({ tag, text: value }) => {
      const type = texts[tag]
      if (type === undefined || tidy(value) === "") return []
      return [quiet.has(type) ? hint(type) : hint(type, value)]
    }),
    ...(main.some(({ tag }) => settings.has(tag)) ? [hint("settings")] : []),
    ...(main.some(({ tag }) => tag === makerNote) ? [hint("maker")] : []),
    // The small picture is a JPG with details of its own, such as the place.
    ...(thumbnail ? [hint("thumbnail"), ...fromPicture(thumbnail)] : []),
  ]
}

const utf8 = new TextDecoder()

/** XMP names what it holds, so finding a name is enough to say that it is there. */
const properties: [FindingType, RegExp][] = [
  [
    "location",
    /GPSL(?:at|ong)itude|photoshop:(?:City|State|Country)|Iptc4xmp\w+:(?:Location|City)/,
  ],
  ["date", /(?:DateTimeOriginal|DateCreated|CreateDate|DateTimeDigitized)\b/],
  ["serial", /SerialNumber|LensID/],
  ["person", /dc:(?:creator|rights)\b|OwnerName|mwg-rs:Name|PersonDisplayName|photoshop:Credit/],
  ["text", /dc:(?:description|title|subject)\b|photoshop:Headline|hierarchicalSubject|UserComment/],
  ["software", /xmp:CreatorTool/],
  ["history", /xmpMM:|crs:|photoshop:History|DerivedFrom/],
  ["thumbnail", /xmp:Thumbnails|xmpGImg:/],
  ["depth", /GDepth:|GImage:|DepthMap/],
  ["gain", /hdrgm:|HDRGainMap/],
  ["video", /MotionPhoto|MicroVideo/],
]

/** A property's text, whether it is written as an attribute or as an element. */
const xmpText = (xmp: string, name: string): string => {
  const [, attribute, element] =
    new RegExp(`\\b${name}(?:\\s*=\\s*["']([^"']*)|>\\s*([^<]*))`).exec(xmp) ?? []
  return (attribute ?? element ?? "").replaceAll("&amp;", "&")
}

const fromXmp = (data: Uint8Array): Hint[] => {
  const xmp = utf8.decode(data)
  const software = xmpText(xmp, "xmp:CreatorTool")
  return [
    ...dated(xmpText(xmp, "exif:DateTimeOriginal") || xmpText(xmp, "photoshop:DateCreated")),
    ...cameraOf(xmpText(xmp, "tiff:Make"), xmpText(xmp, "tiff:Model")),
    ...properties
      .filter(([, pattern]) => pattern.test(xmp))
      .map(([type]) => hint(type, type === "software" ? software : "")),
  ]
}

/** The older way in which newspapers and picture agencies note who, where and what. */
const captions: Record<number, FindingType> = {
  5: "text",
  25: "text",
  55: "date",
  60: "date",
  65: "software",
  80: "person",
  90: "location",
  92: "location",
  95: "location",
  101: "location",
  105: "text",
  110: "person",
  116: "person",
  118: "person",
  120: "text",
  122: "person",
}

const fromIptc = (data: Uint8Array): Hint[] => {
  const hints: Hint[] = []
  let at = data.indexOf(0x1c)
  while (at !== -1 && at + 5 <= data.length) {
    const size = viewOf(data).getUint16(at + 3)
    const type = data[at + 1] === 2 ? captions[data[at + 2] ?? 0] : undefined
    const value = utf8.decode(data.subarray(at + 5, at + 5 + size))
    if (type) hints.push(type === "person" || type === "location" ? hint(type, value) : hint(type))
    at = data.indexOf(0x1c, at + 5 + size)
  }
  return hints
}

/** Photoshop's own notes: IPTC, small pictures, and copies of what else the file has. */
const fromPhotoshop = (data: Uint8Array): Hint[] => {
  const view = viewOf(data)
  const hints: Hint[] = []
  let at = find(data, "8BIM")
  while (at !== -1 && at + 12 <= data.length) {
    const id = view.getUint16(at + 4)
    // The name, its length included, is filled up to an even number of bytes.
    const start = at + 6 + (((data[at + 6] ?? 0) + 2) & ~1)
    if (start + 4 > data.length) break
    const end = start + 4 + view.getUint32(start)
    const content = data.subarray(start + 4, end)
    if (id === 0x0404) hints.push(...fromIptc(content))
    else if (id === 0x0409 || id === 0x040c) hints.push(hint("thumbnail"))
    else if (id === 0x0422) hints.push(...fromExif(content))
    else if (id === 0x0424) hints.push(...fromXmp(content))
    at = find(data, "8BIM", end)
  }
  // Without that wrapping, it may be IPTC as it is.
  return hints.length === 0 ? fromIptc(data) : hints
}

const fromNote = (name: string, value: string): Hint[] => {
  if (/^software$/i.test(name)) return [hint("software", value)]
  if (/^(author|artist|copyright)$/i.test(name)) return [hint("person", value)]
  if (/^(creation time|date:|png:tIME|exif:DateTime)/i.test(name)) {
    const hints = dated(value)
    return hints.length === 0 ? [hint("date")] : hints
  }
  return [hint("text")]
}

/** The details at the start of a picture inside of another file. Only a JPG is put there. */
const fromPicture = (bytes: Uint8Array): Hint[] => {
  const hints: Hint[] = []
  let at = 2
  while (bytes[at] === 0xff && at + 4 <= bytes.length) {
    const marker = bytes[at + 1] ?? 0
    if (marker === 0xda || marker === 0xd9) break
    const end = at + 2 + viewOf(bytes).getUint16(at + 2)
    const data = bytes.subarray(at + 4, end)
    if (marker === 0xe1 && text(data.subarray(0, 6)) === "Exif\0\0") {
      // Not those of a small picture in there in turn, which would never end.
      const own = readExif(data).filter(({ list }) => list === "place")
      hints.push(...placeOf(own))
    } else if (marker === 0xe1) hints.push(...fromXmp(data))
    at = end
  }
  return hints
}

const names: Record<Plain, FindingType> = {
  comment: "text",
  credentials: "credentials",
  date: "date",
  depth: "depth",
  gain: "gain",
  leftover: "leftover",
  other: "other",
  picture: "picture",
  thumbnail: "thumbnail",
  video: "video",
}

const hintsOf = (piece: Piece): Hint[] => {
  switch (piece.kind) {
    case "exif":
      return fromExif(piece.data)
    case "xmp":
      return fromXmp(piece.data)
    case "photoshop":
      return fromPhotoshop(piece.data)
    case "attached":
      return [hint("picture"), ...fromPicture(piece.data)]
    case "note":
      return fromNote(piece.name, piece.value)
    case "profile":
      return [hint("profile", piece.name)]
    default:
      return [hint(names[piece.kind])]
  }
}

/** More than one place or date says no more than the first, which is the most exact. */
const single = new Set<FindingType>(["location", "date"])

/** Says in a few words what the pieces hold. Each of them counts, if only as something else. */
export const describe = (pieces: readonly Piece[]): Finding[] => {
  const hints = pieces.flatMap((piece): Hint[] => {
    const own = hintsOf(piece)
    return own.length === 0 ? [{ type: "other" }] : own
  })
  // The second picture of such a JPG is what holds the extra brightness.
  const isGain =
    pieces.some(({ kind }) => kind === "attached") && hints.some(({ type }) => type === "gain")
  return types.flatMap((type) => {
    const own = hints.filter((one) => one.type === type)
    if (own.length === 0 || (type === "picture" && isGain)) return []
    const values = [...new Set(own.map(({ value = "" }) => value).filter((value) => value !== ""))]
    return [{ type, values: values.slice(0, single.has(type) ? 1 : 3) }]
  })
}
