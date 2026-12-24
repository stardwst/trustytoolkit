import { four, isSame, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"
import { Refusal } from "./split.ts"

/**
 * The parts of a color profile that browsers read to turn numbers into colors, by what the numbers
 * are. None of them reads any other, such as the ones for printing or for another kind of numbers.
 */
const colorTags = {
  gray: ["kTRC", "A2B0", "A2B1", "cicp"],
  other: ["rXYZ", "gXYZ", "bXYZ", "rTRC", "gTRC", "bTRC", "A2B0", "A2B1", "cicp"],
}

/** Parts that no browser goes by, but one that can't be read makes some pass over the profile. */
const checkedTags = ["chad", "B2A0", "B2A1"]

/** How the numbers of a part can be written. In any other way, browsers can't read it. */
const kindsOf: Record<string, string[]> = {
  XYZ: ["XYZ "],
  TRC: ["curv", "para"],
  A2B: ["mft1", "mft2", "mAB "],
  B2A: ["mft1", "mft2", "mBA "],
}

/** Parts that programs which measure screens add: its model and serial number, and its settings. */
const deviceTags = new Set("mmod vcgt vcgp ndin targ".split(" "))

/** Names of color spaces that anyone's photos can be in, so they say nothing about a person. */
const common = new Set([
  "sRGB",
  "sRGB IEC61966-2.1",
  "sRGB IEC61966-2-1 black scaled",
  "sRGB built-in",
  "GIMP built-in sRGB",
  "sRGB2014",
  "Display P3",
  "DCI-P3 D65 Gamut with sRGB Transfer",
  "Adobe RGB (1998)",
  "ProPhoto RGB",
  "ROMM RGB: ISO 22028-2:2013",
  "Apple Wide Color Sharing Profile",
  "Generic RGB Profile",
  "Generic Gray Gamma 2.2 Profile",
  "ITU-R BT.2020-1",
  "Rec. ITU-R BT.709-5",
  "Rec. ITU-R BT.2020-1",
  "Rec. ITU-R BT.2100 PQ",
  "Rec. ITU-R BT.2100 HLG",
  "Dot Gain 20%",
  "Gray Gamma 2.2",
  "sGray",
  "Coated FOGRA39 (ISO 12647-2:2004)",
  "U.S. Web Coated (SWOP) v2",
  "RGB",
  "GRAY",
  "CMYK",
])

/** `far` is one that starts behind the profile, and `size` is given if it isn't the one of its data. */
type Tag = {
  name: string
  data: Uint8Array
  far?: boolean
  size?: number
  /** Whether it is as it should be. */
  sound?: boolean
}

/** The same with everything from its start to the end of the profile, and whether it goes beyond that. */
type Found = Tag & { rest: Uint8Array; long: boolean }

/** A size that goes beyond any profile. */
const tooLong = 0x7fffff00

/** Real profiles have about 40 at most. */
const mostTags = 100

/** WebKit passes over a profile with more, and the others don't. */
const hasTooMany = (profile: Uint8Array): boolean => {
  const count = profile.length < 132 ? 0 : viewOf(profile).getUint32(128)
  return count > mostTags && 132 + count * 12 <= profile.length
}

const tagsOf = (profile: Uint8Array): Found[] => {
  const view = viewOf(profile)
  if (view.getUint32(128) > mostTags) throw new RangeError("The color profile has too many parts.")
  return Array.from({ length: view.getUint32(128) }, (_, index) => {
    const at = 132 + index * 12
    const start = view.getUint32(at + 4)
    const end = start + view.getUint32(at + 8)
    const name = text(profile.subarray(at, at + 4))
    const rest = profile.subarray(start)
    const long = end > profile.length
    return {
      name,
      data: long ? rest : rest.subarray(0, end - start),
      rest,
      long,
      // An empty part can also be at the very end.
      far: start > profile.length || (start === profile.length && end > start),
    }
  })
}

const utf16 = new TextDecoder("utf-16be")

/** What a profile calls itself, in the way of version 2 or 4. */
const nameIn = (data: Uint8Array | undefined): string => {
  if (data === undefined || data.length < 28) return ""
  const view = viewOf(data)
  const read =
    text(data.subarray(0, 4)) === "mluc"
      ? utf16.decode(data.subarray(view.getUint32(24), view.getUint32(24) + view.getUint32(20)))
      : text(data.subarray(12, 12 + view.getUint32(8)))
  return read.replaceAll("\0", "").trim()
}

/** As many bytes as a part has to have. A part that is shorter is damaged. */
const take = (data: Uint8Array, start: number, size: number): Uint8Array => {
  const end = start + size
  if (end > data.length) throw new RangeError("The color profile is cut short.")
  return data.subarray(start, end)
}

/** How many numbers each kind of formula for a curve has. */
const formulas = [1, 3, 4, 5, 7]

/** The numbers of a curve, either a list or a formula. */
const curve = (data: Uint8Array): Uint8Array => {
  const type = text(take(data, 0, 4))
  const view = viewOf(data)
  if (type === "curv") {
    const count = view.getUint32(8)
    return join(latin("curv"), four(0), four(count), take(data, 12, count * 2))
  }
  const count = type === "para" ? formulas[view.getUint16(8)] : undefined
  if (count === undefined) throw new RangeError("The color profile has an unknown curve.")
  return join(latin("para"), four(0), two(view.getUint16(8)), two(0), take(data, 12, count * 4))
}

const padded = (data: Uint8Array): Uint8Array => join(data, new Uint8Array(-data.length & 3))

/** How many colors a grid has, by its steps in each direction. */
const points = (steps: readonly number[]): number => steps.reduce((all, step) => all * step, 1)

const empty = () => new RangeError("The color profile has a table without numbers.")

/** A table of colors with a curve for each number before and after it. */
const table = (data: Uint8Array): Uint8Array => {
  const type = text(take(data, 0, 4))
  const view = viewOf(data)
  const [inputs, outputs, steps] = [view.getUint8(8), view.getUint8(9), view.getUint8(10)]
  if (inputs === 0 || outputs === 0 || steps < 2) throw empty()
  const wide = type === "mft2"
  const [before, after] = wide ? [view.getUint16(48), view.getUint16(50)] : [256, 256]
  const count =
    inputs * before +
    points(Array.from({ length: inputs }, () => steps)) * outputs +
    outputs * after
  return join(
    latin(type),
    four(0),
    Uint8Array.of(inputs, outputs, steps, 0),
    take(data, 12, 36),
    wide ? join(two(before), two(after), take(data, 52, count * 2)) : take(data, 48, count),
  )
}

/** The newer kind of table: up to three sets of curves, with a matrix and the colors in between. */
const chain = (data: Uint8Array): Uint8Array => {
  const type = text(take(data, 0, 4))
  const view = viewOf(data)
  const [inputs, outputs] = [view.getUint8(8), view.getUint8(9)]
  // The first set of curves has to be there, and the other parts don't.
  if (inputs === 0 || outputs === 0 || view.getUint32(12) === 0) throw empty()
  const curves = (start: number, count: number): Uint8Array => {
    const all: Uint8Array[] = []
    let at = start
    for (let index = 0; index < count; index += 1) {
      const one = padded(curve(data.subarray(at)))
      all.push(one)
      at += one.length
    }
    return join(...all)
  }
  const colors = (start: number): Uint8Array => {
    const steps = take(data, start, inputs)
    const size = view.getUint8(start + 16) === 1 ? 1 : 2
    return padded(
      join(
        steps,
        new Uint8Array(16 - inputs),
        Uint8Array.of(size, 0, 0, 0),
        take(data, start + 20, points([...steps]) * outputs * size),
      ),
    )
  }
  // The curves next to the colors that a device shows are counted by its own numbers.
  const [near, far] = type === "mAB " ? [outputs, inputs] : [inputs, outputs]
  const makers = [
    (start: number) => curves(start, near),
    (start: number) => take(data, start, 48),
    (start: number) => curves(start, near),
    colors,
    (start: number) => curves(start, far),
  ]
  const places: Uint8Array[] = []
  const bodies: Uint8Array[] = []
  let end = 32
  for (const [index, make] of makers.entries()) {
    const start = view.getUint32(12 + index * 4)
    const body = start === 0 ? new Uint8Array() : make(start)
    places.push(four(start === 0 ? 0 : end))
    bodies.push(body)
    end += body.length
  }
  return join(latin(type), four(0), Uint8Array.of(inputs, outputs, 0, 0), ...places, ...bodies)
}

const numbers =
  (count: number) =>
  (data: Uint8Array): Uint8Array =>
    join(take(data, 0, 4), four(0), take(data, 8, count))

/** How each part is written anew from its numbers. None of these forms has room for text. */
const writers: Record<string, (data: Uint8Array) => Uint8Array> = {
  "XYZ ": numbers(12),
  sf32: numbers(36),
  cicp: (data) => {
    const [first = 0, curved = 0, matrix = 0, range = 0] = take(data, 8, 4)
    // Numbers that stand for nothing could be anything. These say that it isn't stated.
    const isKnown = first <= 22 && curved <= 18 && matrix <= 14 && range <= 1
    const values = isKnown ? [first, curved, matrix, range] : [2, 2, 0, 0]
    return join(latin("cicp"), four(0), Uint8Array.from(values))
  },
  curv: curve,
  para: curve,
  mft1: table,
  mft2: table,
  "mAB ": chain,
  "mBA ": chain,
}

/** How many numbers a color has, by the name of their kind. */
const channels: Record<string, number> = { GRAY: 1, CMYK: 4 }

const isTable = (name: string): boolean => /^[AB]2[AB]/.test(name)

const written = (name: string, data: Uint8Array): Uint8Array | undefined => {
  const kind = text(data.subarray(0, 4))
  const kinds = kindsOf[name.slice(1)] ?? kindsOf[name.slice(0, 3)]
  if (kinds && !kinds.includes(kind)) return undefined
  try {
    const result = writers[kind]?.(data)
    return result && isTable(name) ? tableOf(name, result) : result
  } catch {
    return undefined
  }
}

/** Whether a table is for as many numbers as it should be. */
const isFitting = (name: string, data: Uint8Array, space: string): boolean => {
  const [inputs, outputs] = data.subarray(8, 10)
  const own = channels[space] ?? 3
  if (name.startsWith("A2B")) return inputs === own && outputs === 3
  // Chromium has no use for one that ends in a single number.
  return inputs === 3 && outputs === own && own > 1
}

/** Browsers read each table that ends in three numbers, whatever it starts with. */
const tableOf = (name: string, data: Uint8Array): Uint8Array => {
  const [inputs = 0, outputs = 0] = data.subarray(8, 10)
  return name.startsWith("A2B") && outputs === 3 ? data : emptyTable(inputs, outputs)
}

/** A table with zeros, for so many numbers. */
const emptyTable = (before: number, after: number): Uint8Array => {
  // No color has more than four, so any more are the same.
  const [inputs, outputs] = [Math.min(before, 5), Math.min(after, 5)]
  return join(
    latin("mft2"),
    four(0),
    Uint8Array.of(inputs, outputs, 2, 0),
    new Uint8Array(36),
    two(2),
    two(2),
    new Uint8Array((inputs * 2 + 2 ** inputs * outputs + outputs * 2) * 2),
  )
}

/**
 * One that can't be read makes some browsers pass over the whole profile, so it stays unreadable. If
 * only its size is too small, Firefox reads it anyway, WebKit does from 8 bytes on, and Chromium minds
 * less than 4 bytes in any part. Of a table that is cut short, Firefox goes on into the bytes behind
 * it, so nobody can tell what it makes of that.
 */
const rewrite = ({ name, data, rest, long }: Found, space: string): Tag => {
  if (long) {
    return { name, data: written(name, rest) ?? new Uint8Array(8), size: tooLong }
  }
  const whole = written(name, data)
  if (whole) {
    return { name, data: whole, sound: !isTable(name) || isFitting(name, whole, space) }
  }
  const size = data.length < 4 ? 0 : data.length < 8 ? 4 : 8
  const other = written(name, rest)
  if (other) return { name, data: other, size }
  if (isTable(name) && text(data.subarray(0, 3)) === "mft")
    throw new Refusal("damaged", { unclear: true })
  return { name, data: new Uint8Array(8), size }
}

const point = (...values: [number, number, number]): Uint8Array =>
  join(latin("XYZ "), four(0), ...values.map(four))

/** The white that all profiles refer to. Each profile has to name one, but browsers don't read it. */
const white = [0xf6d6, 0x10000, 0xd32d] as const

/** Colors to stand for ones that no browser reads: those of nearly every screen. */
const standing: Record<string, Uint8Array> = {
  rXYZ: point(0x6fa2, 0x38f5, 0x0390),
  gXYZ: point(0x6299, 0xb785, 0x18da),
  bXYZ: point(0x24a0, 0x0f84, 0xb6cf),
  TRC: join(latin("curv"), four(0), four(1), two(0x0233)),
}

const isModern = (profile: Uint8Array): boolean => (profile[8] ?? 0) >= 4

const localized = (value: string): Bytes => {
  const letters = join(...Array.from(value, (letter) => two(letter.charCodeAt(0))))
  return join(
    latin("mluc\0\0\0\0"),
    four(1),
    four(12),
    latin("enUS"),
    four(letters.length),
    four(28),
    letters,
  )
}

const described = (value: string): Bytes =>
  join(latin("desc\0\0\0\0"), four(value.length + 1), latin(`${value}\0`), new Uint8Array(78))

/** A profile has to have these two, so they stay, without saying who made it. */
const labels = (name: string, modern: boolean): Tag[] => [
  { name: "desc", data: modern ? localized(name) : described(name) },
  { name: "cprt", data: modern ? localized("Not stated") : latin("text\0\0\0\0Not stated\0") },
]

const versions = new Set([
  0x0200, 0x0210, 0x0220, 0x0230, 0x0240, 0x0400, 0x0410, 0x0420, 0x0430, 0x0440,
])

/** What a profile can be for. WebKit also goes by one that has zeros there. */
const classes = new Set(["mntr", "scnr", "prtr", "spac", "\0\0\0\0"])
/** One that no browser knows. */
const noClass = four(1)
/** The kinds of numbers that it can turn into which others. */
const spaces = new Set(["RGB ", "GRAY", "CMYK"])
const targets = new Set(["XYZ ", "Lab "])

/** Chromium also goes by a profile with another of these. */
const known = (value: string | undefined, all: ReadonlySet<string>, none: Bytes): Bytes =>
  value !== undefined && all.has(value) ? latin(value) : none

/** The first 128 bytes, from the few that say how to read the rest. */
const headerOf = (profile: Uint8Array): Bytes | undefined => {
  const view = viewOf(profile)
  const [kind, space, target] = [12, 16, 20].map((at) => text(profile.subarray(at, at + 4)))
  if (!targets.has(target ?? "")) return undefined
  const version = view.getUint16(8)
  const usual = isModern(profile) ? 0x0420 : 0x0210
  // Browsers don't agree on which of these make a profile count for nothing. So each stays as wrong
  // as it was, but not in its own way.
  const unknown = version === 0x0500 ? version : (profile[8] ?? 0) > 4 ? 0x0900 : undefined
  const intent = view.getUint32(64)
  const isWhite = white.every(
    (value, index) => Math.abs(view.getInt32(68 + index * 4) - value) < 0x028f,
  )
  return join(
    new Uint8Array(8),
    two(versions.has(version) ? version : (unknown ?? usual)),
    two(view.getUint16(10) === 0 ? 0 : 1),
    known(kind, classes, noClass),
    known(space, spaces, four(0)),
    profile.subarray(20, 24),
    // Every profile needs a date, so each gets the same.
    two(2000),
    two(1),
    two(1),
    new Uint8Array(6),
    text(profile.subarray(36, 40)) === "acsp" ? latin("acsp") : new Uint8Array(4),
    new Uint8Array(24),
    // WebKit only minds one that takes more than two bytes, and only in a PNG.
    four(intent <= 3 ? intent : intent < 0xffff ? 4 : 0xffff),
    // The white that all profiles refer to.
    ...(isWhite ? white.map(four) : [new Uint8Array(12)]),
    new Uint8Array(48),
  )
}

/**
 * How long a profile is, or claims to be if that is wrong: longer than it is, or too short. If only
 * parts that aren't read are beyond that length, some browsers go by the others.
 */
type Claim = "right" | "long" | "short" | "nearly"

/** `read` has the parts that are read, and how many of their bytes are needed. */
const claimOf = (profile: Uint8Array, read: ReadonlyMap<string, number>): Claim => {
  const claim = viewOf(profile).getUint32(0)
  if (claim > profile.length) return "long"
  const view = viewOf(profile)
  const count = view.getUint32(128)
  const ends = Array.from({ length: count }, (_, index) => {
    const at = 132 + index * 12
    const name = text(profile.subarray(at, at + 4))
    const [start, size] = [view.getUint32(at + 4), view.getUint32(at + 8)]
    const needed = read.get(name)
    return {
      end: start + size,
      read: needed === undefined ? 0 : start + size,
      needed: needed === undefined ? 0 : start + Math.min(size, needed),
    }
  }).filter(({ end }) => end <= profile.length)
  const least = 132 + count * 12
  if (claim >= Math.max(least, ...ends.map(({ end }) => end))) return "right"
  if (claim >= Math.max(least, ...ends.map((one) => one.read))) return "nearly"
  // Firefox reads a part if its numbers are there, and WebKit only if all of it is.
  if (claim >= Math.max(least, ...ends.map(({ needed }) => needed)))
    throw new Refusal("damaged", { unclear: true })
  return "short"
}

const assemble = (header: Uint8Array, tags: readonly Tag[], claim: Claim): Bytes => {
  const places: Uint8Array[] = []
  const bodies: Uint8Array[] = []
  // Colors often share a curve, which is written once.
  const starts = new Map<string, number>()
  let end = 132 + tags.length * 12
  for (const { name, data, far = false, size = data.length } of tags) {
    if (far) {
      places.push(latin(name), four(tooLong), four(4))
      continue
    }
    const key = text(data)
    const start = starts.get(key) ?? end
    if (start === end) {
      const body = join(data, new Uint8Array(-data.length & 3))
      bodies.push(body)
      starts.set(key, start)
      end += body.length
    }
    places.push(latin(name), four(start), four(size))
  }
  const profile = join(header, four(tags.length), ...places, ...bodies)
  const lengths = {
    right: profile.length,
    long: profile.length + 1,
    nearly: profile.length - 4,
    short: 0,
  }
  profile.set(four(lengths[claim]))
  return profile
}

export type Plain = {
  profile: Bytes
  /** What it was called, if it may say whose device it belongs to. Empty if the name says nothing. */
  device: string | undefined
  /** Whether it held anything else that isn't in the new one, such as who made it. */
  changed: boolean
  /** Whether nothing about it is odd, so that every browser goes by it. */
  sound: boolean
}

/** Whether a part is there twice. WebKit doesn't count one that it can't reach, or that is empty. */
const hasTwice = (tags: readonly Found[]): boolean => {
  const counted = tags.filter((tag) => !tag.far && !tag.long && tag.data.length > 0)
  const isDoubled = (list: readonly Found[]): boolean =>
    new Set(list.map(({ name }) => name)).size < list.length
  // If only one of two counts, browsers take the numbers from different ones.
  if (isDoubled(tags) && counted.length < tags.length) {
    const names = tags.filter((tag) => !counted.includes(tag)).map(({ name }) => name)
    if (names.some((name) => tags.filter((tag) => tag.name === name).length > 1)) {
      throw new Refusal("damaged", { unclear: true })
    }
  }
  return isDoubled(counted)
}

/** Whether browsers find nothing wrong with the start of a profile, but no colors in it. */
export const isBlank = (profile: Uint8Array, space: string): boolean => {
  try {
    const own = colorTags[space === "GRAY" ? "gray" : "other"]
    return (
      spaceOf(profile) === space &&
      headerOf(profile) !== undefined &&
      !tagsOf(profile).some(({ name }) => own.includes(name))
    )
  } catch {
    return false
  }
}

/** The kind of numbers that a profile is for, such as `RGB `. */
export const spaceOf = (profile: Uint8Array): string => text(profile.subarray(16, 20))

/** Whether browsers read what is in a profile, or only mind that there is one. */
export type Use = "read" | "there"

/** Its colors if they are read, and otherwise the ones of nearly every screen. */
const colorsOf = (tags: readonly Found[], space: string, use: Use): Tag[] => {
  const own = space === "GRAY" ? colorTags.gray : colorTags.other
  const partsOf = (names: readonly string[]): Tag[] =>
    names.flatMap((name) => {
      const tag = tags.find((one) => one.name === name)
      return tag && tag.far !== true ? [rewrite(tag, space)] : []
    })
  const colors = partsOf(own).map((tag): Tag =>
    use === "there" && tag.sound
      ? { name: tag.name, data: standsFor(tag, space), sound: true }
      : tag,
  )
  // Chromium only looks at the second table for printing if there is no first one.
  const hidden = tags.some(({ name }) => name === "B2A0") ? "B2A1" : undefined
  const checked = partsOf(checkedTags.filter((name) => name !== hidden))
  return colors.length === 0 ? [] : colors.concat(checked.filter(({ sound }) => !sound))
}

const standsFor = ({ name, data }: Tag, space: string): Uint8Array =>
  isTable(name)
    ? emptyTable(channels[space] ?? 3, 3)
    : (standing[name] ?? standing[name.slice(1)] ?? data)

/**
 * The same colors in a profile that doesn't say where it comes from. The one of a screen can hold
 * its model and serial number. `undefined` if it is damaged, which browsers then ignore too.
 */
export const plain = (profile: Uint8Array, use: Use = "read"): Plain | undefined => {
  if (hasTooMany(profile)) throw new Refusal("damaged", { unclear: true })
  try {
    const header = headerOf(profile)
    if (header === undefined) return undefined
    const tags = tagsOf(profile)
    const space = spaceOf(profile)
    const colors = colorsOf(tags, space, use)
    if (colors.length === 0) return undefined
    const name = nameIn(tags.find((tag) => tag.name === "desc")?.data)
    const isCommon = name === "" || common.has(name)
    const isLong = tags.some((tag) => tag.long && !tag.far)
    const isShort = tags.some((tag) => !tag.far && tag.data.length < 4)
    const label =
      isCommon && name !== "" && !isShort && !isLong
        ? name
        : spaces.has(space)
          ? space.trim()
          : "RGB"
    // Where anything is out of reach, WebKit passes over that part, and the others over the profile.
    const isFar = tags.some((tag) => tag.far)
    // WebKit also passes over a profile that has a part twice.
    const isTwice = hasTwice(tags)
    const far = { name: "desc", data: new Uint8Array(), far: true }
    const [title = far, ...others] = labels(label, isModern(profile))
    const claim = claimOf(
      profile,
      new Map([
        // Firefox also minds one of these that it can't reach.
        ...checkedTags.map((tag) => [tag, 0] as const),
        ...colors.map((tag) => [tag.name, tag.data.length] as const),
      ]),
    )
    // One that is wrong in two ways can count in some browsers for one, and not for the other.
    const isBroken = isTwice || colors.some((tag) => tag.sound !== true)
    const isCut = claim === "nearly" || claim === "short"
    if (isCut && (isFar || isShort || isLong || isBroken))
      throw new Refusal("damaged", { unclear: true })
    if (isShort && (isFar || isLong)) throw new Refusal("damaged", { unclear: true })
    const first = isFar
      ? far
      : isShort
        ? { ...title, size: 0 }
        : isLong
          ? { ...title, size: tooLong }
          : title
    const result = assemble(
      header,
      [
        first,
        ...Array.from({ length: isTwice ? 2 : 1 }, () => ({ name: "wtpt", data: point(...white) })),
        ...colors,
        // The last one is what a length that is a little too short leaves out.
        ...others,
      ],
      claim,
    )
    const isDevice = tags.some((tag) => deviceTags.has(tag.name))
    const isUsual =
      spaces.has(space) &&
      classes.has(text(header.subarray(12, 16))) &&
      viewOf(header).getUint32(8) < 0x0500_0000 &&
      viewOf(header).getUint16(10) === 0 &&
      text(header.subarray(36, 40)) === "acsp" &&
      viewOf(header).getUint32(64) <= 3 &&
      viewOf(header).getUint32(68) > 0
    return {
      profile: result,
      device: isCommon ? (isDevice ? "" : undefined) : name,
      changed: !isSame(profile, result),
      sound:
        isUsual &&
        claim === "right" &&
        !(isFar || isShort || isLong || isTwice) &&
        colors.length >= (space === "GRAY" ? 1 : 6) &&
        colors.every((tag) => tag.sound),
    }
  } catch (error) {
    if (error instanceof Refusal) throw error
    return undefined
  }
}
