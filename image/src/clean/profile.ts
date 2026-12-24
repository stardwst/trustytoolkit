import { four, isSame, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"

/** The parts of a color profile that turn numbers into colors, as browsers and most programs do. */
const colorTags = new Set(
  (
    "rXYZ gXYZ bXYZ rTRC gTRC bTRC kTRC wtpt bkpt lumi chad cicp " +
    "A2B0 A2B1 A2B2 A2B3 B2A0 B2A1 B2A2 B2A3"
  ).split(" "),
)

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

type Tag = { name: string; data: Uint8Array }

/** Real profiles have about 40 at most. */
const mostTags = 100

const tagsOf = (profile: Uint8Array): Tag[] => {
  const view = viewOf(profile)
  if (view.getUint32(128) > mostTags) throw new RangeError("The color profile has too many parts.")
  return Array.from({ length: view.getUint32(128) }, (_, index) => {
    const at = 132 + index * 12
    const start = view.getUint32(at + 4)
    const end = start + view.getUint32(at + 8)
    if (end > profile.length) throw new RangeError("The color profile is cut short.")
    return { name: text(profile.subarray(at, at + 4)), data: profile.subarray(start, end) }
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

/** A table of colors with a curve for each number before and after it. */
const table = (data: Uint8Array): Uint8Array => {
  const type = text(take(data, 0, 4))
  const view = viewOf(data)
  const [inputs, outputs, steps] = [view.getUint8(8), view.getUint8(9), view.getUint8(10)]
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
  cicp: numbers(4),
  curv: curve,
  para: curve,
  mft1: table,
  mft2: table,
  "mAB ": chain,
  "mBA ": chain,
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

/** What a profile can be for, and the kinds of numbers it can turn into which others. */
const classes = new Set(["mntr", "scnr", "prtr", "spac"])
const spaces = new Set(["RGB ", "GRAY", "CMYK"])
const targets = new Set(["XYZ ", "Lab "])

/** The first 128 bytes, from the few that say how to read the rest. */
const headerOf = (profile: Uint8Array): Bytes | undefined => {
  const view = viewOf(profile)
  const [kind, space, target] = [12, 16, 20].map((at) => text(profile.subarray(at, at + 4)))
  if (!classes.has(kind ?? "") || !spaces.has(space ?? "") || !targets.has(target ?? "")) {
    return undefined
  }
  const version = view.getUint16(8)
  const intent = view.getUint32(64)
  return join(
    new Uint8Array(8),
    two(versions.has(version) ? version : isModern(profile) ? 0x0420 : 0x0210),
    two(0),
    profile.subarray(12, 24),
    // Every profile needs a date, so each gets the same.
    two(2000),
    two(1),
    two(1),
    new Uint8Array(6),
    latin("acsp"),
    new Uint8Array(24),
    four(intent <= 3 ? intent : 0),
    // The white that all profiles refer to.
    four(0xf6d6),
    four(0x10000),
    four(0xd32d),
    new Uint8Array(48),
  )
}

const assemble = (header: Uint8Array, tags: readonly Tag[]): Bytes => {
  const places: Uint8Array[] = []
  const bodies: Uint8Array[] = []
  // Colors often share a curve, which is written once.
  const written = new Map<string, number>()
  let end = 132 + tags.length * 12
  for (const { name, data } of tags) {
    const key = text(data)
    const start = written.get(key) ?? end
    if (start === end) {
      const body = join(data, new Uint8Array(-data.length & 3))
      bodies.push(body)
      written.set(key, start)
      end += body.length
    }
    places.push(latin(name), four(start), four(data.length))
  }
  const profile = join(header, four(tags.length), ...places, ...bodies)
  profile.set(four(profile.length))
  return profile
}

export type Plain = {
  profile: Bytes
  /** What it was called, if it may say whose device it belongs to. Empty if the name says nothing. */
  device: string | undefined
  /** Whether it held anything else that isn't in the new one, such as who made it. */
  changed: boolean
}

/**
 * The same colors in a profile that doesn't say where it comes from. The one of a screen can hold
 * its model and serial number. `undefined` if it is damaged, which browsers then ignore too.
 */
export const plain = (profile: Uint8Array): Plain | undefined => {
  try {
    if (text(profile.subarray(36, 40)) !== "acsp") return undefined
    const header = headerOf(profile)
    if (header === undefined) return undefined
    const tags = tagsOf(profile)
    const colors = [...colorTags].flatMap((name) => {
      const data = tags.find((tag) => tag.name === name)?.data
      const write = data && writers[text(data.subarray(0, 4))]
      return write ? [{ name, data: write(data) }] : []
    })
    if (colors.length === 0) return undefined
    const name = nameIn(tags.find((tag) => tag.name === "desc")?.data)
    const known = name === "" || common.has(name)
    const label = known && name !== "" ? name : text(profile.subarray(16, 20)).trim()
    const result = assemble(header, [...labels(label, isModern(profile)), ...colors])
    const isDevice = tags.some((tag) => deviceTags.has(tag.name))
    return {
      profile: result,
      device: known ? (isDevice ? "" : undefined) : name,
      changed: !isSame(profile, result),
    }
  } catch {
    return undefined
  }
}
