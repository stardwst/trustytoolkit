import { pngChunk } from "@trustytoolkit/image/chunk"
import { pngChunks, type Chunk } from "@trustytoolkit/image/inspect"

import {
  deflate,
  four,
  inflate,
  inflateStart,
  isSame,
  join,
  latin,
  text,
  two,
  packedOnly,
  viewOf,
} from "../bytes.ts"
import { onlyLook } from "../exif.ts"
import { isBlank, plain, spaceOf, type Plain } from "../profile.ts"
import { gather, Refusal, type Piece, type Split } from "../split.ts"
import { noteColors, type Block } from "./pngColors.ts"

const refuse = (): never => {
  throw new Refusal("damaged")
}

type Header = { width: number; height: number; depth: number; type: number; interlaced: boolean }

/** How many numbers a pixel has, and how many bits these can take up, by the way colors are saved. */
const kinds: Record<number, { numbers: number; depths: number[] }> = {
  0: { numbers: 1, depths: [1, 2, 4, 8, 16] },
  2: { numbers: 3, depths: [8, 16] },
  3: { numbers: 1, depths: [1, 2, 4, 8] },
  4: { numbers: 2, depths: [8, 16] },
  6: { numbers: 4, depths: [8, 16] },
}
/** Pixels point into a list of colors. */
const listed = 3

const readHeader = ({ data }: Chunk): Header => {
  if (data.length !== 13) return refuse()
  const view = viewOf(data)
  const [width, height] = [view.getUint32(0), view.getUint32(4)]
  const [depth = 0, type = 0, packing, filter, interlace = 0] = data.subarray(8)
  const isKnown = kinds[type]?.depths.includes(depth) && packing === 0 && filter === 0
  if (!isKnown || interlace > 1 || width === 0 || height === 0) return refuse()
  return { width, height, depth, type, interlaced: interlace === 1 }
}

const headerChunk = ({ width, height, depth, type, interlaced }: Header): Uint8Array =>
  pngChunk(
    "IHDR",
    join(four(width), four(height), Uint8Array.of(depth, type, 0, 0, interlaced ? 1 : 0)),
  )

/** Where the seven rounds of an interlaced picture start, and how far apart their pixels are. */
const rounds = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const

/** The rows that a picture is saved in, all at once or in rounds. */
const blocksOf = ({ interlaced }: Header, width: number, height: number): Block[] =>
  interlaced
    ? rounds.map(([left, top, right, below]) => ({
        across: Math.max(0, Math.ceil((width - left) / right)),
        down: Math.max(0, Math.ceil((height - top) / below)),
      }))
    : [{ across: width, down: height }]

/** How many bytes the pixels take up once they are unpacked. Each row starts with one of its own. */
const sizeOf = (header: Header, width: number, height: number): number => {
  const bits = header.depth * (kinds[header.type]?.numbers ?? 0)
  return blocksOf(header, width, height).reduce(
    (sum, { across, down }) => sum + (across > 0 ? down * (1 + Math.ceil((across * bits) / 8)) : 0),
    0,
  )
}

/** What a chunk says about the colors, if it makes sense. */
type Rule = (data: Uint8Array, header: Header, colors: number) => Uint8Array | undefined

/** The list of colors is only needed by pixels that point into it. For others it is a suggestion. */
const palette: Rule = (data, { type, depth }) =>
  type === listed && data.length > 0 && data.length % 3 === 0 && data.length / 3 <= 2 ** depth
    ? data
    : undefined

/** How many colors a list can have. */
const mostColors = 256

/** Which color is see-through, or how much so each one of the list is. */
const transparency: Rule = (data, { type, depth }, colors) => {
  // One that is too long only counts in Chromium, so it stays too long, by a single zero. No browser
  // goes by a list with more colors than there can be.
  if (type === listed) {
    return join(data.subarray(0, colors), new Uint8Array(data.length > colors ? 1 : 0))
  }
  const more = new Uint8Array(data.length > (type === 0 ? 2 : 6) ? 1 : 0)
  const size = type === 0 ? 2 : 6
  if ((type !== 0 && type !== 2) || data.length < size) return undefined
  const view = viewOf(data)
  const values = Array.from({ length: size / 2 }, (_, index) => view.getUint16(index * 2))
  // Only as many bits count as a pixel has. But Chromium compares a pixel with the whole last byte, so
  // if any other bit is set there, it finds no such color. Whether one is set is kept, not which.
  const counted = 2 ** depth - 1
  const others = 0xff & ~counted
  const colorsLeft = values.map((value) => two((value & counted) | (value & others ? others : 0)))
  return join(...colorsLeft, more)
}

/** How the number one is written in these colors. */
const one = 100_000

type Point = [x: number, y: number]

const pointsOf = (data: Uint8Array): Point[] => {
  const view = viewOf(data)
  return [0, 8, 16, 24].map((at) => [view.getUint32(at), view.getUint32(at + 4)])
}

/**
 * White, red, green and blue as two numbers each. That of white can't be zero, as it is divided by.
 * Chromium doesn't go by a brightness next to numbers that can't be, so these stay, as zeros. Firefox
 * goes by some that can't be, and shows other colors for each. No file from a real program has those.
 */
const primaries: Rule = (data) => {
  const points = pointsOf(data)
  if (points[0]?.[1] === 0) return new Uint8Array(32)
  if (points.flat().some((value) => value > one)) return refuse()
  return data
}

/** Twice the area of a triangle. It is negative if its corners go the other way around. */
const side = ([x, y]: Point, other: Point, third: Point): number =>
  (other[0] - x) * (third[1] - y) - (other[1] - y) * (third[0] - x)

/**
 * Whether these can be colors. Next to a color profile, that is all that any browser wants to know:
 * WebKit passes over the profile if they can't.
 */
const canBe = (data: Uint8Array): boolean => {
  const points = pointsOf(data)
  // It takes numbers with the highest bit for a mistake, and passes over them.
  if (points.flat().some((value) => value > 0x7fffffff)) return true
  if (points.some(([x, y]) => x + y > one)) return false
  const [white = [0, 0], red = [0, 0], green = [0, 0], blue = [0, 0]] = points
  if (white[1] === 0) return false
  // White has to be within the triangle of the others.
  const all = side(red, green, blue)
  return [side(white, green, blue), side(red, white, blue), side(red, green, white)].every(
    (part) => all !== 0 && part / all > 0,
  )
}

/** The white and the basic colors of the standard for screens. */
const usual = [31_270, 32_900, 64_000, 33_000, 30_000, 60_000, 15_000, 6000]

/** Whether these are the colors of that standard, or as close to them as WebKit wants them. */
const areUsual = (data: Uint8Array): boolean =>
  pointsOf(data)
    .flat()
    .every((value, index) => Math.abs(value - (usual[index] ?? 0)) <= 100)

/** Colors as four numbers, which stand for a standard each. */
const standard: Rule = ([first = 0, curve = 0, matrix, range = 0]) =>
  first <= 22 && curve <= 18 && matrix === 0 && range <= 1
    ? Uint8Array.of(first, curve, 0, range)
    : undefined

/** The bytes as they are. */
const same: Rule = (data) => data

/** How long some chunks have to be. Browsers pass over any other, and go on to the next of its kind. */
const lengths: Record<string, number> = {
  cHRM: 32,
  cICP: 4,
  cLLI: 8,
  gAMA: 4,
  mDCV: 24,
  pHYs: 9,
  sRGB: 1,
}

const isSized = ({ name, data }: Chunk): boolean => data.length === (lengths[name] ?? data.length)

/** There are four, from 0 to 3. WebKit goes by this chunk even if it has another, like the first. */
const intent: Rule = ([value = 0]) => Uint8Array.of(Math.min(value, 4))

/** Whether this is for a screen that is brighter than usual, which needs to know how bright. */
const isBright = (code: Uint8Array | undefined): boolean => code?.[1] === 16 || code?.[1] === 18

/** As many pixels to a meter as 25,400 to an inch, which is more than any scanner or printer has. */
const mostPerMeter = 1_000_000

const resolutionOf = (data: Uint8Array | undefined): Uint8Array | undefined => {
  if (data === undefined) return undefined
  const view = viewOf(data)
  const [across, down, unit] = [view.getUint32(0), view.getUint32(4), view.getUint8(8)]
  // Without a unit, all it can say is that pixels aren't square.
  const says = unit === 1 || (unit === 0 && across !== down)
  const isReal = [across, down].every((value) => value > 0 && value <= mostPerMeter)
  return says && isReal ? data : undefined
}

type Written = { name: string; content: Uint8Array }

/** The biggest profile and note that get unpacked. Bigger ones aren't of a photo. */
const mostProfile = 16_000_000
const mostNote = 1_000_000
/** How many notes get unpacked to say what is in them. */
const mostOpen = 100

/** How many bytes all pixels can unpack to: a photo with 250 million of them, as exact as can be. */
const mostPixels = 2_000_000_000

/** A profile with a name this long only counts in Chromium, and none does with a longer one. */
const longestName = 80

type Profile = Plain & { content: Uint8Array; sure: boolean }

/** The color profile as it is written anew, unless no browser goes by it. */
const profileOf = async (
  data: Uint8Array,
  type: number,
): Promise<Profile | "blank" | undefined> => {
  const end = data.indexOf(0)
  if (end < 1 || end > longestName || data[end + 1] !== 0) return undefined
  const unpacked = await inflateStart(data.subarray(end + 2), mostProfile)
  if (unpacked === undefined) return undefined
  const { data: profile, right } = unpacked
  const isGray = type % 4 === 0
  const space = spaceOf(profile)
  // Browsers don't read one for another kind of numbers. But some then mind less what else there is.
  const isOther = space === "CMYK" || (space === "GRAY" && !isGray)
  const result = plain(profile, isOther ? "there" : "read")
  if (result === undefined)
    return isBlank(profile, type === 0 || type === 4 ? "GRAY" : "RGB ") ? "blank" : undefined
  const isLong = end === longestName
  const packed = await deflate(result.profile)
  return {
    ...result,
    // Chromium passes over one without the sum at its end.
    content: join(
      latin(`${isLong ? "ICC".padEnd(longestName, "-") : "ICC"}\0\0`),
      right ? packed : packed.subarray(0, -4),
    ),
    sure: result.sound && right && !isLong && space === "RGB " && !isGray,
  }
}

/** Whether both have the same name in front, up to the zero that ends it. */
const isNamedSo = (data: Uint8Array, other: Uint8Array): boolean => {
  const end = other.indexOf(0) + 1
  return isSame(data.subarray(0, end), other.subarray(0, end))
}

/**
 * One that no browser goes by, but WebKit then passes over a brightness that comes next. It only
 * does so if there are more bytes of it than this.
 */
const mostIgnored = 91
const noProfile = join(latin("ICC\0\u0001"), new Uint8Array(mostIgnored))

const utf8 = new TextDecoder()

/** ImageMagick writes EXIF and the like as letters: a name, a length and pairs of hex digits. */
const raw = /^Raw profile type (\w+)$/

const fromHex = (value: string): Uint8Array => {
  const digits = value.replace(/^\s*\w+\s+\d+\s+/, "").replaceAll(/[^\da-f]/gi, "")
  return Uint8Array.from({ length: digits.length >> 1 }, (_, index) =>
    Number.parseInt(digits.slice(index * 2, index * 2 + 2), 16),
  )
}

const rawKinds: Record<string, "exif" | "xmp" | "photoshop"> = {
  exif: "exif",
  APP1: "exif",
  xmp: "xmp",
  iptc: "photoshop",
  "8bim": "photoshop",
}

const noteOf = (name: string, value: Uint8Array): Piece => {
  if (name === "XML:com.adobe.xmp") return { kind: "xmp", data: value }
  const kind = rawKinds[raw.exec(name)?.[1] ?? ""]
  if (kind !== undefined) return { kind, data: fromHex(text(value)) }
  return { kind: "note", name, value: utf8.decode(value) }
}

/** What a chunk that is taken out says. Unless it is `open`, nothing gets unpacked for that. */
const describe = async ({ name, data }: Chunk, open: boolean): Promise<Piece> => {
  const end = data.indexOf(0)
  const key = text(data.subarray(0, Math.max(0, end)))
  // A note that can't be unpacked is taken out like any other. There is just less to say about it.
  const unpack = async (packed: Uint8Array) =>
    open ? (await inflate(packed, mostNote)).data : new Uint8Array()
  switch (name) {
    case "eXIf":
      return { kind: "exif", data }
    case "tEXt":
      return noteOf(key, data.subarray(end + 1))
    case "zTXt":
      return noteOf(key, await unpack(data.subarray(end + 2)))
    case "iTXt": {
      const language = data.indexOf(0, end + 3)
      const start = data.indexOf(0, language + 1) + 1
      const value = data.subarray(start)
      return noteOf(key, data[end + 1] === 1 ? await unpack(value) : value)
    }
    case "tIME":
      return { kind: "date" }
    case "caBX":
      return { kind: "credentials" }
    default:
      return { kind: "other" }
  }
}

/** The pictures of an animation: where each goes and for how long, and its pixels. */
type Frame = { control: Uint8Array; first: boolean; data: Uint8Array[] }

/** Packed pixels, and how many there are. */
type Pixels = { data: Uint8Array; width: number; height: number }

/** The pixels of the main picture, and the animation, if there is one that moves. */
const readFrames = (chunks: readonly Chunk[]) => {
  const main: Uint8Array[] = []
  const frames: Frame[] = []
  let isOver = false
  for (const [index, { name, data }] of chunks.entries()) {
    if (name === "IDAT") {
      // The pixels are in one row of chunks, or a browser won't show the file.
      if (isOver) refuse()
      main.push(data)
      isOver = chunks[index + 1]?.name !== "IDAT"
    } else if (name === "fcTL") frames.push({ control: data, first: main.length === 0, data: [] })
    else if (name === "fdAT") frames.at(-1)?.data.push(data.subarray(4))
  }
  // Behind the pixels, it doesn't count.
  const start = chunks.slice(
    0,
    chunks.findIndex(({ name }) => name === "IDAT"),
  )
  const plays = start.find(({ name }) => name === "acTL")?.data
  const isMoving = plays !== undefined && chunks.some(({ name }) => name === "fdAT")
  return { main, frames, plays: isMoving ? plays : undefined }
}

const animate = async (
  { frames, plays }: ReturnType<typeof readFrames>,
  main: Uint8Array,
  header: Header,
): Promise<{
  start: Written[]
  main: Written[]
  rest: Written[]
  shown: Pixels[]
  isReset: boolean
}> => {
  const pixels = [{ name: "IDAT", content: main }]
  const shown: Pixels[] = [{ data: main, width: header.width, height: header.height }]
  if (plays === undefined) return { start: [], main: pixels, rest: [], shown, isReset: false }
  if (plays.length !== 8 || viewOf(plays).getUint32(0) !== frames.length) return refuse()
  let count = 0
  let isReset = false
  const next = () => {
    count += 1
    return four(count - 1)
  }
  const [before, rest]: [Written[], Written[]] = [[], []]
  for (const { control, first, data } of frames) {
    if (control.length !== 26) return refuse()
    const view = viewOf(control)
    const [width = 0, height = 0, left = 0, top = 0] = [4, 8, 12, 16].map((at) =>
      view.getUint32(at),
    )
    const [clear = 0, blend = 0] = control.subarray(24)
    const fits = left + width <= header.width && top + height <= header.height
    if (width === 0 || height === 0 || !fits || clear > 2 || blend > 1) return refuse()
    const list = first ? before : rest
    list.push({ name: "fcTL", content: join(next(), control.subarray(4)) })
    // The first picture of the animation can be the main one.
    if (first) {
      if (before.length > 1 || width !== header.width || height !== header.height) return refuse()
    } else {
      const content = join(...data)
      // oxlint-disable-next-line no-await-in-loop
      const packed = await packedOnly(content, sizeOf(header, width, height))
      if (packed === undefined) return refuse()
      isReset ||= packed !== content
      shown.push({ data: packed, width, height })
      list.push({ name: "fdAT", content: join(next(), packed) })
    }
  }
  return {
    start: [{ name: "acTL", content: plays }, ...before],
    main: pixels,
    rest,
    shown,
    isReset,
  }
}

/** Whether a chunk is as it was written, by its checksum. */
const isSound = (bytes: Uint8Array, { name, data, end }: Chunk): boolean =>
  isSame(pngChunk(name, data).subarray(-4), bytes.subarray(end - 4, end))

export const splitPng = async (bytes: Uint8Array): Promise<Split> => {
  const every = gather(pngChunks(bytes))
  // Browsers pass over a damaged chunk if they can do without it, as a small letter in front says.
  const chunks: Chunk[] = []
  const lost: Piece[] = []
  for (const chunk of every) {
    if (isSound(bytes, chunk)) chunks.push(chunk)
    else if (/^[A-Z]/.test(chunk.name)) return refuse()
    else lost.push({ kind: "other" })
  }
  const [head] = chunks
  const isTwice = chunks.filter(({ name }) => name === "IHDR").length > 1
  if (head?.name !== "IHDR" || isTwice) return refuse()
  const header = readHeader(head)
  const pictures = readFrames(chunks)
  const { plays, frames } = pictures
  const whole = sizeOf(header, header.width, header.height)
  // No picture of an animation is bigger than the whole.
  if (whole * Math.max(1, plays ? frames.length : 1) > mostPixels) return refuse()
  const main = join(...pictures.main)
  const packed = (await packedOnly(main, whole)) ?? refuse()
  const moving = await animate(pictures, packed, header)

  // A second chunk of a kind doesn't count, and neither does one behind the pixels. What is
  // see-through is counted by the list of colors, so it has to come after that.
  const pixelsAt = chunks.findIndex(({ name }) => name === "IDAT")
  const start = chunks.slice(0, pixelsAt).filter(isSized)
  const first = (name: string) => start.find((chunk) => chunk.name === name)
  const used = new Set<Chunk>([head])
  // Browsers don't agree on what is said about the colors behind their list, or on which color is
  // see-through in front of it. So each stays on its side.
  const listing = first("PLTE")
  // One that ends within a color keeps Chromium from showing the picture, and the others don't agree on
  // what comes behind it.
  if (listing && (listing.data.length === 0 || listing.data.length % 3 !== 0)) return refuse()
  const isBehind = (chunk: Chunk): boolean =>
    listing !== undefined && start.indexOf(chunk) > start.indexOf(listing)
  const front: Written[] = []
  const behind: Written[] = []
  // Something may have come behind the packed pixels, or their sum was wrong.
  let isReset = packed !== main || moving.isReset
  const add = (chunk: Chunk, content: Uint8Array, name = chunk.name) => {
    const { data } = chunk
    used.add(chunk)
    // Packing a profile again gives other bytes, which says nothing about what is in it.
    if (name !== "iCCP") isReset ||= !isSame(data, content)
    const list = isBehind(chunk) ? behind : front
    list.push({ name, content })
  }
  const write = (name: string, content: Uint8Array | undefined) => {
    const chunk = first(name)
    if (chunk && content) add(chunk, content)
  }
  const by = (name: string, rule: Rule, colors = 0) => {
    const data = first(name)?.data
    return data && rule(data, header, colors)
  }

  const removed = lost.slice(0, 1)
  const list = by("PLTE", palette)
  if (header.type === listed && list === undefined) return refuse()
  const count = (list?.length ?? 0) / 3
  // A color that no pixel has could be anything, such as a hidden text.
  const seen = new Set<number>()
  if (header.type === listed) {
    for (const { data, width, height } of moving.shown) {
      const blocks = blocksOf(header, width, height)
      // oxlint-disable-next-line no-await-in-loop
      await noteColors(data, blocks, header.depth, count, seen)
    }
  }
  const colorsLeft = list?.map((value, index) => (seen.has(Math.floor(index / 3)) ? value : 0))

  const own = first("iCCP")
  // Next to a profile or a standard, each may be there once. If one is there twice, Firefox and WebKit
  // go by others than Chromium, depending on the order. No file from a real program has that.
  const isDoubled = (name: string): boolean =>
    start.filter((chunk) => chunk.name === name).length > 1
  const isNamed = own !== undefined || first("sRGB") !== undefined
  if (isNamed && ["iCCP", "sRGB", "gAMA", "cHRM"].some(isDoubled)) return refuse()
  // WebKit also passes over a brightness if there are basic colors twice.
  if (first("gAMA") !== undefined && isDoubled("cHRM")) return refuse()
  const found = own && (await profileOf(own.data, header.type))
  const profile = found === "blank" ? undefined : found
  const code = by("cICP", standard)
  write("cICP", code)
  // Firefox also goes by a brightness next to a standard, and WebKit by whatever is next to a profile
  // or a standard, depending on the order. So these stay in the order that they came in.
  const curve = by("gAMA", same)
  const standing = by("sRGB", intent)
  const mixture = first("cHRM")?.data
  // Basic colors only count next to a profile, or to a brightness without a standard.
  const isStandard = standing !== undefined && standing[0] !== 4
  const isAfter = (name: string, other: string): boolean => {
    const places = [name, other].map((each) => start.findIndex((chunk) => chunk.name === each))
    return Math.min(...places) >= 0 && (places[0] ?? 0) > (places[1] ?? 0)
  }
  const basics = () => {
    if (mixture === undefined) return undefined
    if (isStandard) {
      // If they can't be, WebKit goes by a brightness in front of them, and not by the standard.
      const isBetween = curve && isAfter("cHRM", "gAMA") && isAfter("sRGB", "cHRM")
      if (isBetween && !canBe(mixture)) return new Uint8Array(32)
      // WebKit goes by the standard if that comes first. Behind a profile, it compares it with the
      // colors that follow, and passes over the profile if they are others.
      if (!profile || !isAfter("sRGB", "iCCP")) return undefined
      const isOther = isAfter("cHRM", "sRGB") && !areUsual(mixture)
      return isOther || !canBe(mixture) ? new Uint8Array(32) : undefined
    }
    if (profile?.sure) return canBe(mixture) ? undefined : new Uint8Array(32)
    return curve || profile ? primaries(mixture, header, 0) : undefined
  }
  const isLost = own !== undefined && found === undefined && curve && own.data.length > mostIgnored
  const contents: Record<string, Uint8Array | undefined> = {
    iCCP: profile?.content ?? (isLost ? noProfile : undefined),
    sRGB: standing,
    gAMA: curve,
    cHRM: basics(),
  }
  // Chromium passes over a brightness of zero, and goes by the next one.
  const isZero = curve !== undefined && viewOf(curve).getUint32(0) === 0
  const next = start.find(({ name, data }) => name === "gAMA" && viewOf(data).getUint32(0) > 0)
  for (const chunk of start) {
    if (chunk === first(chunk.name)) write(chunk.name, contents[chunk.name])
    else if (isZero && chunk === next) add(chunk, chunk.data)
  }
  // Of all that is said about a bright picture, browsers only go by how bright its brightest spot is,
  // or else the screen that it was made on.
  const spots = ["cLLI", "mDCV"].map((name) => ({ name, data: first(name)?.data }))
  const [spot, screen] = spots.map(({ data }, index) => data?.subarray(index * 16, index * 16 + 4))
  const brightest = [spot, screen].find((value) => value?.some((byte) => byte > 0))
  if (isBright(code) && brightest) {
    const chunk = first(brightest === spot ? "cLLI" : "mDCV")
    if (chunk) add(chunk, join(brightest, new Uint8Array(4)), "cLLI")
  }
  if (profile?.device !== undefined) removed.push({ kind: "profile", name: profile.device })
  else if (own && profile) isReset ||= profile.changed || !isNamedSo(own.data, profile.content)
  const resolution = resolutionOf(first("pHYs")?.data)
  const resolved = first("pHYs")
  if (resolved && resolution) {
    used.add(resolved)
    isReset ||= !isSame(resolved.data, resolution)
    front.push({ name: "pHYs", content: resolution })
  }
  // Chromium goes by the first that is long enough, or for a list by the first with no more than there
  // can be, and the others by the first that is right.
  const size = header.type === 0 ? 2 : 6
  const isRight = ({ data }: Chunk): boolean =>
    header.type === listed ? data.length <= count : data.length === size
  const isEnough = ({ data }: Chunk): boolean =>
    header.type === listed ? data.length <= mostColors : data.length >= size
  const lists = start
    .slice(header.type === listed && listing ? start.indexOf(listing) : 0)
    .filter(({ name, data }) => name === "tRNS" && data.length > 0)
  const seeThrough = new Set([lists.find(isEnough), lists.find(isRight)])
  for (const chunk of seeThrough) {
    const content = chunk && transparency(chunk.data, header, count)
    if (chunk && content) {
      const isSeen = (index: number) => header.type !== listed || index >= count || seen.has(index)
      add(
        chunk,
        content.map((value, index) => (isSeen(index) ? value : 255)),
      )
    }
  }
  // A list that no pixel needs only stays, with a single black, to mark the sides.
  const isMark = behind.length > 0 || front.some(({ name }) => name === "tRNS")
  const colors = colorsLeft ?? (isMark ? new Uint8Array(3) : undefined)
  if (listing && colors) {
    used.add(listing)
    isReset ||= !isSame(listing.data, colors)
    front.push({ name: "PLTE", content: colors })
  }

  // It stays where it was, as browsers pass over one that comes after the pixels.
  const exif = chunks.find(({ name }) => name === "eXIf")
  const turned = exif && onlyLook(exif.data)
  const isLate = exif && chunks.indexOf(exif) > pixelsAt
  const note = turned ? [{ name: "eXIf", content: turned }] : []
  if (exif && turned && isSame(exif.data, turned)) used.add(exif)

  const pixels = new Set(plays ? ["IDAT", "acTL", "fcTL", "fdAT"] : ["IDAT"])
  for (const chunk of chunks) {
    const { name } = chunk
    if (used.has(chunk) || name === "IEND" || (pixels.has(name) && name !== "acTL")) continue
    if (name === "acTL" && plays && chunk === first("acTL")) continue
    // oxlint-disable-next-line no-await-in-loop
    removed.push(await describe(chunk, removed.length < mostOpen))
  }
  if (isReset || (chunks.at(-1)?.data.length ?? 0) > 0) removed.push({ kind: "other" })
  // Programs that write over a longer file can leave the end of what was there before.
  if ((chunks.at(-1)?.end ?? 0) < bytes.length) removed.push({ kind: "leftover" })

  const parts = [
    ...front,
    ...behind,
    ...(isLate ? [] : note),
    ...moving.start,
    ...moving.main,
    ...moving.rest,
    ...(isLate ? note : []),
    { name: "IEND", content: new Uint8Array() },
  ].map(({ name, content }) => pngChunk(name, content))
  return {
    parts: [bytes.subarray(0, 8), headerChunk(header), ...parts],
    removed,
    kept: {
      turned: turned !== undefined,
      colors: [code, profile, curve].some((value) => value !== undefined),
      resolution: resolution !== undefined,
      cropped: false,
    },
  }
}
