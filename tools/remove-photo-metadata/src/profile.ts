import { four, join, latin, text, two, viewOf, type Bytes } from "./bytes.ts"

/** The parts of a color profile that turn numbers into colors. */
const colorTags = new Set(
  (
    "rXYZ gXYZ bXYZ rTRC gTRC bTRC kTRC wtpt bkpt lumi chad cicp aarg aagg aabg " +
    "A2B0 A2B1 A2B2 A2B3 B2A0 B2A1 B2A2 B2A3 D2B0 D2B1 D2B2 D2B3 B2D0 B2D1 B2D2 B2D3"
  ).split(" "),
)

/** How those parts may be written. None of these forms has room for text. */
const numberTypes = new Set([
  "XYZ ",
  "curv",
  "para",
  "sf32",
  "mft1",
  "mft2",
  "mAB ",
  "mBA ",
  "mpet",
  "cicp",
])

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
  "Color",
])

type Tag = { name: string; data: Uint8Array }

const tagsOf = (profile: Uint8Array): Tag[] => {
  const view = viewOf(profile)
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

/** The first 128 bytes, without the date, maker, model and program. */
const headerOf = (profile: Uint8Array): Bytes => {
  const header = new Uint8Array(128)
  for (const [start, end] of [
    [8, 24],
    [36, 40],
    [44, 48],
    [56, 80],
  ] as const) {
    header.set(profile.subarray(start, end), start)
  }
  // Every profile needs a date, so each gets the same.
  header.set([...two(2000), ...two(1), ...two(1)], 24)
  return header
}

const assemble = (header: Uint8Array, tags: readonly Tag[]): Bytes => {
  const table: Uint8Array[] = []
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
    table.push(latin(name), four(start), four(data.length))
  }
  const profile = join(header, four(tags.length), ...table, ...bodies)
  profile.set(four(profile.length))
  return profile
}

export type Plain = {
  profile: Bytes
  /** What it was called, if it may say whose device it belongs to. Empty if the name says nothing. */
  device: string | undefined
}

/**
 * The same colors in a profile that doesn't say where it comes from. The one of a screen can hold
 * its model and serial number. `undefined` if it is damaged, which browsers then ignore too.
 */
export const plain = (profile: Uint8Array): Plain | undefined => {
  try {
    if (text(profile.subarray(36, 40)) !== "acsp") return undefined
    const tags = tagsOf(profile)
    const colors = tags.filter(
      ({ name, data }) => colorTags.has(name) && numberTypes.has(text(data.subarray(0, 4))),
    )
    if (colors.length === 0) return undefined
    const name = nameIn(tags.find((tag) => tag.name === "desc")?.data)
    const known = name === "" || common.has(name)
    // The kind of numbers that it is for, such as RGB. A damaged profile may have anything there.
    const space = text(profile.subarray(16, 20)).trim()
    const label = [name, space].find((own) => common.has(own)) ?? "Color"
    return {
      profile: assemble(headerOf(profile), [...labels(label, isModern(profile)), ...colors]),
      device:
        known && !tags.some((tag) => deviceTags.has(tag.name)) ? undefined : known ? "" : name,
    }
  } catch {
    return undefined
  }
}
