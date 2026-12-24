import { readFileSync } from "node:fs"
import { crc32, deflateSync, inflateSync } from "node:zlib"

import { four, join, latin, two, type Bytes } from "./bytes.ts"

/** Photos put together for the specs, and ways to hide things in them. */

const fixture = (name: string): Bytes =>
  new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)))

/** Is in everything that gets planted, so that it can be looked for in the result. */
export const secret = "Zq7Hidden"

/** Everywhere that a text could still be, in each way that these formats write one. */
export const isIn = (bytes: Uint8Array, value: string): boolean => {
  const letters = Array.from(value)
  const forms = [
    value,
    letters.map((letter) => `\0${letter}`).join(""),
    letters.map((letter) => `${letter}\0`).join(""),
    Buffer.from(value).toString("hex"),
  ]
  const packed: Uint8Array[] = []
  // Whatever can be unpacked from anywhere in the file.
  for (let at = bytes.indexOf(0x78); at !== -1; at = bytes.indexOf(0x78, at + 1)) {
    try {
      packed.push(inflateSync(bytes.subarray(at)))
    } catch {
      // Nothing was packed here.
    }
  }
  return [bytes, ...packed].some((part) => {
    const all = Buffer.from(part).toString("latin1")
    return forms.some((form) => all.includes(form))
  })
}

export const segment = (marker: number, ...data: (Uint8Array | string)[]): Bytes => {
  const content = join(...data.map((part) => (typeof part === "string" ? latin(part) : part)))
  return join(Uint8Array.of(0xff, marker), two(content.length + 2), content)
}

export const plainJpeg = fixture("plain.jpg")
export const plainHeic = fixture("plain.heic")
export const restarts = fixture("restarts.jpg")
export const progressive = fixture("progressive.jpg")
export const transparent = fixture("lossy.webp")
/** Kinds of JPG that few programs write, but all browsers show. */
export const rare = {
  "one color sample for four pixels": fixture("411.jpg"),
  "ink colors stored as light": fixture("ycck.jpg"),
  "a round of pixels for each color": fixture("separate.jpg"),
  "that, and marks for a fresh start": fixture("separate-restarts.jpg"),
}
/** Twelve bits for each color, which no browser shows. */
export const twelve = fixture("twelve.jpg")

/** Puts segments right after the start of a JPG. */
export const withSegments = (...segments: Uint8Array[]): Bytes =>
  join(plainJpeg.subarray(0, 2), ...segments, plainJpeg.subarray(2))

/** Puts bytes that belong to nothing between two segments of a JPG. */
export const between = (bytes: Uint8Array): Bytes => {
  const end = 4 + ((plainJpeg[4] ?? 0) << 8) + (plainJpeg[5] ?? 0)
  return join(plainJpeg.subarray(0, end), bytes, plainJpeg.subarray(end))
}

export const pngChunk = (name: string, ...data: (Uint8Array | string)[]): Bytes => {
  const parts = data.map((part) => (typeof part === "string" ? latin(part) : part))
  const content = join(latin(name), ...parts)
  return join(four(content.length - 4), content, four(crc32(content)))
}

export const pngStart = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)
export const pngHeader = pngChunk("IHDR", four(2), four(1), Uint8Array.of(8, 2, 0, 0, 0))
/** Two pixels, red and blue. */
export const pixels = deflateSync(Uint8Array.of(0, 255, 0, 0, 0, 0, 255))

/** A PNG with more chunks before its pixels, after them, and behind its end. */
export const png = (before: Uint8Array[] = [], after: Uint8Array[] = [], rest = ""): Bytes =>
  join(
    pngStart,
    pngHeader,
    ...before,
    pngChunk("IDAT", pixels),
    ...after,
    pngChunk("IEND"),
    latin(rest),
  )

/** The same picture, as an animation of two. */
export const animatedPng = (...after: Uint8Array[]): Bytes => {
  const frame = (order: number) =>
    pngChunk("fcTL", ...[order, 2, 1, 0, 0].map(four), two(1), two(10), two(0))
  return png(
    [pngChunk("acTL", four(2), four(0)), frame(0)],
    [frame(1), pngChunk("fdAT", four(2), pixels), ...after],
  )
}

const little = (value: number): Bytes => four(value).toReversed()

export const webpChunk = (name: string, ...data: (Uint8Array | string)[]): Bytes => {
  const content = join(...data.map((part) => (typeof part === "string" ? latin(part) : part)))
  return join(latin(name), little(content.length), content, new Uint8Array(content.length % 2))
}

/** One pixel, saved without loss. */
export const webpPixels = webpChunk(
  "VP8L",
  Uint8Array.of(0x2f, 0, 0, 0, 0x10, 7, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 7),
)

export const webpFile = (...chunks: Uint8Array[]): Bytes => webpChunk("RIFF", "WEBP", ...chunks)

export const plainWebp = webpFile(webpPixels)

/** With the header that says what else there is, by one bit for each. */
export const webp = (flags: number, before: Uint8Array[], after: Uint8Array[]): Bytes =>
  webpFile(
    webpChunk("VP8X", Uint8Array.of(flags, 0, 0, 0, 0, 0, 0, 0, 0, 0)),
    ...before,
    webpPixels,
    ...after,
  )

export const animatedWebp = (...inside: Uint8Array[]): Bytes =>
  webpFile(
    webpChunk("VP8X", Uint8Array.of(2, 0, 0, 0, 0, 0, 0, 0, 0, 0)),
    webpChunk("ANIM", new Uint8Array(6)),
    webpChunk("ANMF", new Uint8Array(16), webpPixels, ...inside),
    webpChunk("ANMF", new Uint8Array(16), webpPixels),
  )

export type Tag = [tag: number, type: number, count: number, value: Uint8Array]

const word = (value: string): Uint8Array => latin(`${value}\0`)

/** A list of details, with what doesn't fit into it right behind. */
export const list = (tags: Tag[], start: number, next = 0): Bytes => {
  const outside: Uint8Array[] = []
  let end = start + 2 + tags.length * 12 + 4
  const rows = tags.map(([tag, type, count, value]) => {
    const head = join(two(tag), two(type), four(count))
    if (value.length <= 4) return join(head, value, new Uint8Array(4 - value.length))
    outside.push(value)
    end += value.length
    return join(head, four(end - value.length))
  })
  return join(two(tags.length), ...rows, four(next), ...outside)
}

const fraction = (...values: number[]): Uint8Array =>
  join(...values.map((value) => join(four(value), four(1))))

const place = (latitude: number, longitude: number): Tag[] => [
  [1, 2, 2, word("N")],
  [2, 5, 3, fraction(latitude, 30, 0)],
  [3, 2, 2, word("W")],
  [4, 5, 3, fraction(longitude, 15, 0)],
]

/** EXIF data with the place, the camera, its serial number, a maker's note and a small picture. */
export const exif = ({ orientation = 1, thumbnail = new Uint8Array() } = {}): Bytes => {
  const lists = (first: number, second: number, third: number, last: number, picture: number) => [
    list(
      [
        [0x010f, 2, 8, word("Trusted")],
        [0x0110, 2, secret.length + 1, word(secret)],
        [0x0112, 3, 1, two(orientation)],
        [0x8769, 4, 1, four(second)],
        [0x8825, 4, 1, four(third)],
      ],
      first,
      last,
    ),
    list(
      [
        [0x9003, 2, 20, word("2024:05:03 14:05:09")],
        [0x927c, 7, secret.length + 1, word(secret)],
        [0xa431, 2, secret.length + 1, word(secret)],
      ],
      second,
    ),
    list(place(52, 21), third),
    list(
      [
        [0x0201, 4, 1, four(picture)],
        [0x0202, 4, 1, four(thumbnail.length)],
      ],
      last,
    ),
  ]
  // The lengths don't depend on where the lists are, so a first try tells where they end up.
  const [one, two_, three, four_] = lists(8, 0, 0, 0, 0).map(({ length }) => length) as [
    number,
    number,
    number,
    number,
  ]
  const [second, third, last] = [8 + one, 8 + one + two_, 8 + one + two_ + three]
  return join(latin("MM\0*"), four(8), ...lists(8, second, third, last, last + four_), thumbnail)
}

/** EXIF data with one list, and one that it points to: that of the place, or of the camera. */
export const exifWith = (tags: Tag[], pointer?: number, inner: Tag[] = []): Bytes => {
  const own = (start: number): Tag[] =>
    pointer === undefined ? tags : [...tags, [pointer, 4, 1, four(start)]]
  const first = list(own(0), 8)
  return join(
    latin("MM\0*"),
    four(8),
    list(own(8 + first.length), 8),
    list(inner, 8 + first.length),
  )
}

/** EXIF data that only has the place. */
export const placeOnly = (): Bytes => exifWith([], 0x8825, place(48, 2))

export const xmp = (content = `<dc:creator>${secret}</dc:creator>`): string =>
  `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:exif="http://ns.adobe.com/exif/1.0/">${content}</rdf:Description></rdf:RDF></x:xmpmeta>`

/** Photoshop's wrapping around notes such as IPTC. */
export const resource = (id: number, data: Uint8Array): Bytes =>
  join(latin("8BIM"), two(id), two(0), four(data.length), data, new Uint8Array(data.length % 2))

export const iptc = (id: number, value: string): Bytes =>
  join(Uint8Array.of(0x1c, 2, id), two(value.length), latin(value))

const color = (...values: number[]) => join(latin("XYZ \0\0\0\0"), ...values.map(four))

/** A color profile of a screen, as a program that measures it makes one. */
export const profile = (name = `${secret} screen`): Bytes => {
  const wide = join(...Array.from(name, (letter) => two(letter.charCodeAt(0))))
  const curve = join(latin("curv\0\0\0\0"), four(1), two(0x0233))
  const tags: [string, Uint8Array][] = [
    [
      "desc",
      join(
        latin("mluc\0\0\0\0"),
        four(1),
        four(12),
        latin("enUS"),
        four(wide.length),
        four(28),
        wide,
      ),
    ],
    ["cprt", join(latin("text\0\0\0\0"), word(`${secret} copyright`))],
    ["mmod", join(latin("mmod\0\0\0\0"), latin(secret))],
    ["wtpt", color(0xf351, 0x10000, 0x116cc)],
    ["rXYZ", color(0x83de, 0x3dbe, 0xffffffbb)],
    ["gXYZ", color(0x4abf, 0xb137, 0xab9)],
    ["bXYZ", color(0x2838, 0x110b, 0xc8b9)],
    ["rTRC", curve],
    ["gTRC", curve],
    ["bTRC", curve],
  ]
  const header = new Uint8Array(128)
  header.set(latin("mntrRGB XYZ "), 12)
  header.set(latin("acsp"), 36)
  header.set(four(0x04000000), 8)
  header.set([...two(2024), ...two(5), ...two(3)], 24)
  header.set(latin("Zq7H"), 48)
  header.set([...four(0xf6d6), ...four(0x10000), ...four(0xd32d)], 68)
  let end = 132 + tags.length * 12
  const rows = tags.map(([tag, data]) => {
    end += data.length + (-data.length & 3)
    return join(latin(tag), four(end - data.length - (-data.length & 3)), four(data.length))
  })
  const bodies = tags.map(([, data]) => join(data, new Uint8Array(-data.length & 3)))
  const whole = join(header, four(tags.length), ...rows, ...bodies)
  whole.set(four(whole.length))
  return whole
}
