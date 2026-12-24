import { find, text, viewOf } from "@trustytoolkit/image/clean/bytes"
import { readExif, thumbnailIn, type Entry } from "@trustytoolkit/image/clean/exif"
import type { Piece, Plain } from "@trustytoolkit/image/clean/split"

/** What people get to know about a photo, in the order in which they see it. */
export const types = [
  "location",
  "date",
  "zone",
  "camera",
  "host",
  "lens",
  "serial",
  "id",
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
  "hidden",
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
  const [whole = Number.NaN, ...rest] = numbers
  // Some write 0/0 for minutes and seconds that they don't know.
  const [minutes = 0, seconds = 0] = rest.map((part) => (Number.isFinite(part) ? part : 0))
  const value = whole + minutes / 60 + seconds / 3600
  return /^[SW]/i.test(side) ? -value : value
}

const places = { height: 6, area: 0x1c, day: 0x1d }

/** Further numbers about the place: height, speed, direction, and what the camera pointed at. */
const around = new Set([places.height, 0x0b, 0x0d, 0x0f, 0x11, 0x14, 0x16, 0x18, 0x1a, 0x1f])

/** As maps take it. Four digits are exact to about ten meters. */
const placeOf = (entries: readonly Entry[]): Hint[] => {
  const place = entries.filter(({ list }) => list === "place")
  if (place.length === 0) return []
  const entryOf = (tag: number) => place.find((entry) => entry.tag === tag)
  const latitude = degrees(entryOf(2)?.numbers ?? [], entryOf(1)?.text ?? "")
  const longitude = degrees(entryOf(4)?.numbers ?? [], entryOf(3)?.text ?? "")
  const isOnMap = Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
  if (isOnMap) return [hint("location", `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`)]
  // Cameras without a signal leave the numbers empty. Each one that is there tells something.
  const isNamed = (entryOf(places.area)?.text ?? "").trim() !== ""
  const isKnown = place.some(({ tag, numbers }) => around.has(tag) && Number.isFinite(numbers[0]))
  const isHalf = Number.isFinite(latitude) || Number.isFinite(longitude)
  return [hint(isNamed || isKnown || isHalf ? "location" : "other")]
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
  0x010d: "text",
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
  0xa433: "lens",
  0xa436: "text",
  0xa437: "person",
  0xa438: "person",
  0xa439: "software",
  0xa43a: "software",
  0xa43b: "software",
  0xa43c: "software",
  0x013c: "host",
  0xa420: "id",
  0x9010: "zone",
  0x9011: "zone",
  0x9012: "zone",
  0x9286: "text",
  0x9c9b: "text",
  0x9c9c: "text",
  0x9c9d: "person",
  0x9c9e: "text",
  0x9c9f: "text",
}

/** The date of the photo comes before that of its last change. */
const dates = [0x9003, 0x9004, 0x0132]

/** Exposure, aperture, sensitivity, focal length, flash and the like. */
const settings = new Set([
  0x829a, 0x829d, 0x8822, 0x8827, 0x8830, 0x8831, 0x8832, 0x9201, 0x9202, 0x9203, 0x9204, 0x9205,
  0x9206, 0x9207, 0x9208, 0x9209, 0x920a, 0x9214, 0xa20e, 0xa20f, 0xa210, 0xa214, 0xa215, 0xa217,
  0xa300, 0xa301, 0xa401, 0xa402, 0xa403, 0xa404, 0xa405, 0xa406, 0xa407, 0xa408, 0xa409, 0xa40a,
  0xa40c, 0xa432, 0xa460, 0xa461, 0xa462,
])

/** How the picture is laid out, and where to find the rest. Every program notes that. */
const layout = new Set([
  0x0100, 0x0101, 0x0102, 0x0103, 0x0106, 0x0112, 0x0115, 0x011a, 0x011b, 0x0128, 0x0201, 0x0202,
  0x0213, 0x8769, 0x8825, 0x9000, 0x9101, 0xa000, 0xa001, 0xa002, 0xa003, 0xa005,
])

/** Parts of a second. */
const moments = new Set([0x9290, 0x9291, 0x9292])

const makerNote = 0x927c

/** Kinds of which the page only says that they are there. */
const quiet = new Set<FindingType>(["text", "serial", "id"])

/** Whether a detail is of a kind that has no line of its own. */
const isUnnamed = ({ list, tag }: Entry): boolean => {
  if (list === "thumbnail" || list === "place") return false
  const isNamed = tag in texts || settings.has(tag) || moments.has(tag) || dates.includes(tag)
  return !isNamed && !layout.has(tag) && ![0x010f, 0x0110, makerNote].includes(tag)
}

/** `inside` is for the details of a small picture, whose own small picture isn't looked at. */
const fromExif = (data: Uint8Array, inside = false): Hint[] => {
  const entries = readExif(data)
  const main = entries.filter(({ list }) => list !== "thumbnail" && list !== "place")
  const textOf = (tag: number) => main.find((entry) => entry.tag === tag)?.text ?? ""
  const thumbnail = inside ? undefined : thumbnailIn(data)
  return [
    ...placeOf(entries),
    ...dates.flatMap((tag) => dated(textOf(tag))),
    ...entries
      .filter(({ list, tag }) => list === "place" && tag === places.day)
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
    ...(entries.some(isUnnamed) ? [hint("other")] : []),
  ]
}

const utf8 = new TextDecoder()

/** XMP names what it holds, so finding a name is enough to say that it is there. */
const properties: [FindingType, RegExp][] = [
  [
    "location",
    /\bGPS(?!Version|TimeStamp|DateStamp)|photoshop:(?:City|State|Country)|:(?:Location|City|State|Country|ProvinceState|Sublocation|WorldRegion)/,
  ],
  ["date", /:(?:DateTime|DateCreated|CreateDate|ModifyDate|MetadataDate|GPS(?:Time|Date)Stamp)/],
  ["zone", /:OffsetTime/],
  ["lens", /aux:Lens(?!ID|Serial)|:Lens(?:Model|Make)\b/],
  ["serial", /SerialNumber|LensID/],
  ["id", /:ImageUniqueID|:DigImageGUID/],
  [
    "person",
    /dc:(?:creator|rights|contributor|publisher)\b|xmpRights:|OwnerName|:Owner\b|:Artist|:Copyright|mwg-rs:Name|PersonDisplayName|PersonInImage|photoshop:(?:Credit|Source|AuthorsPosition|CaptionWriter)|:CreatorContactInfo|:Ci(?:Email|Tel|Adr|Url)|[Ee]mail/,
  ],
  [
    "text",
    /dc:(?:description|title|subject)\b|photoshop:(?:Headline|Instructions|Category)|hierarchicalSubject|UserComment|ImageDescription|:AltText|:ExtDescr/,
  ],
  ["software", /xmp:CreatorTool|tiff:Software/],
  ["history", /xmpMM:|crs:|photoshop:History|DerivedFrom/],
  [
    "settings",
    /exif(?:EX)?:(?:FNumber|Exposure|Aperture|Shutter|ISO|Photographic|FocalLength|Flash|Metering|WhiteBalance|Brightness|SceneType|LightSource)/,
  ],
  ["thumbnail", /xmp:Thumbnails|xmpGImg:/],
  ["depth", /GDepth:|GImage:|DepthMap/],
  ["gain", /hdrgm:|HDRGainMap/],
  ["video", /MotionPhoto|MicroVideo/],
]

/** Names that are part of how XMP is written, or say how the picture is laid out. */
const frame =
  /^(?:x|xml|xmlns|rdf|st\w+|crs|tiff|Container|Item):|^exif:(?:ExifVersion|FlashpixVersion|ColorSpace|Pixel[XY]Dimension|ComponentsConfiguration|Compressed)|^dc:format|^photoshop:(?:ColorMode|ICCProfile)/

/** A property's text, whether it is written as an attribute or as an element. */
const xmpText = (xmp: string, name: string): string => {
  const [, attribute, element] =
    new RegExp(`\\b${name}(?:\\s*=\\s*["']([^"']*)|>\\s*([^<]*))`).exec(xmp) ?? []
  return (attribute ?? element ?? "").replaceAll("&amp;", "&")
}

const wides = { little: new TextDecoder("utf-16le"), big: new TextDecoder("utf-16be") }

/** It can be written with two bytes to a letter, one of which is empty in most. */
const xmpOf = (data: Uint8Array): string => {
  const [first, second] = data[0] === 0xfe || data[0] === 0xff ? data.subarray(2) : data
  if (first === 0) return wides.big.decode(data)
  return second === 0 ? wides.little.decode(data) : utf8.decode(data)
}

const fromXmp = (data: Uint8Array): Hint[] => {
  const xmp = xmpOf(data)
  const textOf = (...names: string[]) =>
    names.map((name) => xmpText(xmp, name)).find((value) => value !== "") ?? ""
  const software = textOf("xmp:CreatorTool")
  const names = new Set(
    Array.from(xmp.matchAll(/[\s<]([A-Za-z_][\w.-]*:[A-Za-z_][\w.-]*)/g), ([, name = ""]) => name),
  )
  const isKnown = (name: string) =>
    frame.test(name) || properties.some(([, pattern]) => pattern.test(name))
  return [
    ...dated(
      textOf(
        "exif:DateTimeOriginal",
        "photoshop:DateCreated",
        "xmp:CreateDate",
        "xmp:ModifyDate",
        "xmp:MetadataDate",
      ),
    ),
    ...cameraOf(textOf("tiff:Make"), textOf("tiff:Model")),
    ...properties
      .filter(([, pattern]) => pattern.test(xmp))
      .map(([type]) => hint(type, type === "software" ? software : "")),
    ...([...names].every(isKnown) ? [] : [hint("other")]),
  ]
}

/** The older way in which newspapers and picture agencies note who, where and what. */
const captions: Record<number, FindingType> = {
  5: "text",
  15: "text",
  20: "text",
  25: "text",
  26: "location",
  27: "location",
  40: "text",
  55: "date",
  60: "date",
  62: "date",
  63: "date",
  65: "software",
  70: "software",
  80: "person",
  85: "person",
  90: "location",
  92: "location",
  95: "location",
  100: "location",
  101: "location",
  103: "id",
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
    // The first list, and the first part of the second, only say how it is written.
    const isOwn = data[at + 1] === 2 && data[at + 2] !== 0
    const type = isOwn ? (captions[data[at + 2] ?? 0] ?? "other") : undefined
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
    else hints.push(hint("other"))
    at = find(data, "8BIM", end)
  }
  // Without that wrapping, it may be IPTC as it is.
  if (hints.length === 0) return fromIptc(data)
  return hints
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
    const isExif = marker === 0xe1 && text(data.subarray(0, 5)) === "Exif\0"
    if (isExif) hints.push(...fromExif(data, true))
    else if (marker === 0xe1) hints.push(...fromXmp(data))
    else if (marker === 0xed) hints.push(...fromPhotoshop(data))
    else if (marker === 0xfe) hints.push(hint("text"))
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
  hidden: "hidden",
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
