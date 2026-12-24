import { deflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { find, four, isSame, join, latin, two, viewOf, type Bytes } from "./bytes.ts"
import * as make from "./fixtures.ts"
import { boxesIn } from "./formats/boxes.ts"
import { cleanPhoto, look } from "./photo.ts"

const { secret, segment, pngChunk, webpChunk, webpFile } = make

/** Fits where there is only room for a number or two, and is part of the longer one. */
const short = "Zq7"
const number = latin("Zq7H")

/** `refused` is for places that make a photo one that can't be shown, or can't be trusted. */
type Case = [where: string, photo: Uint8Array, answer?: "refused"]

const jpg = make.plainJpeg

/** Where a segment of the sample starts and ends. The pixels are behind the last one. */
const at = (marker: number): { start: number; end: number } => {
  let start = 2
  for (;;) {
    const end = start + 2 + viewOf(jpg).getUint16(start + 2)
    if (jpg[start + 1] === marker) return { start, end }
    start = end
  }
}

/** The sample with something else in place of one of its segments. */
const instead = (marker: number, change: (data: Uint8Array) => Uint8Array): Bytes => {
  const { start, end } = at(marker)
  return join(jpg.subarray(0, start), change(jpg.subarray(start + 4, end)), jpg.subarray(end))
}

const longer = (marker: number): Bytes => instead(marker, (data) => segment(marker, data, secret))

const before = (marker: number, ...parts: Uint8Array[]): Bytes => {
  const { start } = at(marker)
  return join(jpg.subarray(0, start), ...parts, jpg.subarray(start))
}

/** The sample with something between its pixels and its end. */
const late = (...parts: Uint8Array[]): Bytes =>
  join(jpg.subarray(0, -2), ...parts, jpg.subarray(-2))

const secretSteps = join(Uint8Array.of(3), latin(secret.repeat(8)).subarray(0, 64))
/** A table for codes of 8 bits, whose values are the letters. */
const secretCodes = join(
  Uint8Array.of(0x13),
  new Uint8Array(7),
  Uint8Array.of(6),
  new Uint8Array(8),
  latin("Zq7Hid"),
)

const progressive = make.progressive
const lastScan = progressive.lastIndexOf(0xda) - 1

/** The first mark for a fresh start among the pixels. */
const firstRestart = find(make.restarts, "\u00ff\u00d0")

const jpegs: Case[] = [
  [
    "the version and resolution of the JFIF segment",
    make.withSegments(segment(0xe0, "JFIF\0Zq7Hidd\0\0")),
  ],
  [
    "a second JFIF segment",
    make.withSegments(
      segment(0xe0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0", secret),
      segment(0xe0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0"),
    ),
  ],
  ["the fields of the Adobe segment", make.withSegments(segment(0xee, "AdobeZq7Hid\x01"))],
  [
    "bytes behind the Adobe segment's own",
    make.withSegments(segment(0xee, "Adobe\0\x64\0\0\0\0\x01", secret)),
  ],
  [
    "a first Adobe segment, of which the last counts",
    make.withSegments(segment(0xee, "AdobeZq7Hid\0"), segment(0xee, "Adobe\0\x64\0\0\0\0\x01")),
  ],
  ["a table of steps that no color uses", before(0xc0, segment(0xdb, secretSteps))],
  [
    "a table of steps that is written over",
    make.withSegments(segment(0xdb, Uint8Array.of(0), secretSteps.subarray(1))),
  ],
  ["the end of a table of steps", longer(0xdb), "refused"],
  ["a table of codes that no color uses", before(0xda, segment(0xc4, secretCodes))],
  ["the end of a table of codes", longer(0xc4), "refused"],
  ["tables behind the pixels", late(segment(0xdb, secretSteps), segment(0xc4, secretCodes))],
  ["the end of the size", longer(0xc0), "refused"],
  ["a second size", before(0xda, segment(0xc0, secret)), "refused"],
  ["the end of the segment before the pixels", longer(0xda), "refused"],
  [
    "numbers that only other kinds of JPG use",
    instead(0xda, (data) => segment(0xda, data.subarray(0, -3), short)),
  ],
  [
    "the names of the colors",
    jpg.map((byte, index) => {
      const [size, scan] = [at(0xc0).start + 10, at(0xda).start + 5]
      const places = [size, size + 3, size + 6, scan, scan + 2, scan + 4]
      const place = places.indexOf(index)
      return place === -1 ? byte : (latin(short)[place % 3] ?? 0)
    }),
  ],
  [
    "how often the pixels start afresh, if they never do",
    make.withSegments(segment(0xdd, "Zq"), segment(0xdd, "7H")),
  ],
  ["the end of that segment", make.withSegments(segment(0xdd, "\0\0", secret)), "refused"],
  ["a height that is noted later", make.withSegments(segment(0xdc, secret))],
  ["settings for a kind of packing that isn't used", make.withSegments(segment(0xcc, secret))],
  ["bytes right behind the last pixel", late(latin(secret))],
  [
    "bytes between two rounds of pixels",
    join(progressive.subarray(0, lastScan), latin(secret), progressive.subarray(lastScan)),
    "refused",
  ],
  [
    "bytes before a fresh start",
    join(
      make.restarts.subarray(0, firstRestart),
      latin(secret),
      make.restarts.subarray(firstRestart),
    ),
  ],
  ["a comment behind the pixels", late(segment(0xfe, secret))],
  [
    "a comment between two rounds of pixels",
    join(progressive.subarray(0, lastScan), segment(0xfe, secret), progressive.subarray(lastScan)),
  ],
  [
    "a further round of pixels",
    late(segment(0xda, "\x01\x01\0\0\x3f\0"), latin(secret)),
    "refused",
  ],
  [
    "bytes behind marks for a fresh start",
    late(...Array.from(secret, (letter) => latin(`\u00ff\u00d0${letter}`))),
    "refused",
  ],
  [
    "bytes behind the pixels, after a marker that stands alone",
    late(latin(`\u00ff\u0001${secret}`)),
    "refused",
  ],
  [
    "EXIF that starts in an unusual way",
    make.withSegments(segment(0xe1, "Exif\0\u00ff", make.exif({ orientation: 6 }))),
  ],
]

const pixels = pngChunk("IDAT", make.pixels)
const row = Uint8Array.of(0, 255, 0, 0, 0, 0, 255)
const end = pngChunk("IEND")
const pngWith = (...chunks: Uint8Array[]): Bytes => join(make.pngStart, ...chunks)
const head = (...rest: (Uint8Array | string)[]) =>
  pngChunk("IHDR", four(2), four(1), Uint8Array.of(8, 2, 0, 0, 0), ...rest)
const control = (order: number, delay = 1) =>
  pngChunk("fcTL", ...[order, 2, 1, 0, 0].map(four), two(delay), two(10), two(0))

const wrongSum = pngChunk("gAMA", four(45_455))
wrongSum.set(number, wrongSum.length - 4)

const pngs: Case[] = [
  ["the end of the header", pngWith(head(secret), pixels, end), "refused"],
  ["a second header", make.png([pngChunk("IHDR", secret)]), "refused"],
  ["a chunk before the header", pngWith(pngChunk("CgBI", number), head(), pixels, end), "refused"],
  [
    "rows below the last one",
    pngWith(head(), pngChunk("IDAT", deflateSync(join(row, latin(secret)))), end),
    "refused",
  ],
  [
    "bytes behind the packed pixels",
    pngWith(head(), pngChunk("IDAT", make.pixels, secret), end),
    "refused",
  ],
  [
    "a text between two parts of the pixels",
    pngWith(
      head(),
      pngChunk("IDAT", make.pixels.subarray(0, 5)),
      pngChunk("tEXt", "a\0", secret),
      pngChunk("IDAT", make.pixels.subarray(5)),
      end,
    ),
    "refused",
  ],
  ["the end of the last chunk", pngWith(head(), pixels, pngChunk("IEND", secret))],
  ["a checksum", make.png([wrongSum])],
  ...[
    "gAMA",
    "pHYs",
    "cHRM",
    "sRGB",
    "sBIT",
    "bKGD",
    "tRNS",
    "hIST",
    "sPLT",
    "cICP",
    "mDCV",
    "cLLI",
    "PLTE",
  ].map((name): Case => [
    `a ${name} chunk that is too long`,
    make.png([pngChunk(name, secret.repeat(5))]),
  ]),
  [
    "a second chunk of a kind that counts once",
    make.png([pngChunk("gAMA", four(45_455)), pngChunk("gAMA", number)]),
  ],
  ["a list of colors that no pixel needs", make.png([pngChunk("PLTE", secret)])],
  [
    "the brightness of a screen that isn't needed",
    make.png([pngChunk("cLLI", secret.slice(0, 8))]),
  ],
  [
    "the first of two chunks for the brightness",
    make.png([pngChunk("gAMA", number), pngChunk("gAMA", four(45_455))]),
  ],
  ["a resolution that nothing has", make.png([pngChunk("pHYs", number, number, "\x01")])],
  [
    "an animation that is only announced behind the pixels",
    make.png(
      [],
      [
        pngChunk("acTL", four(1), number),
        pngChunk("fcTL", secret),
        pngChunk("fdAT", four(0), secret),
      ],
    ),
  ],
  ["the resolution, without a unit", make.png([pngChunk("pHYs", number, number, "\0")])],
  [
    "the name of the color profile",
    make.png([pngChunk("iCCP", `${secret}\0\0`, deflateSync(make.profile("Display P3")))]),
  ],
  [
    "bytes behind the packed color profile",
    make.png([pngChunk("iCCP", "ICC\0\0", deflateSync(make.profile("Display P3")), secret)]),
  ],
  [
    "parts of an animation that there isn't",
    make.png(
      [pngChunk("acTL", number, number), control(0)],
      [pngChunk("fdAT", number, secret).fill(0, 4, 4)].slice(1),
    ),
  ],
  ["a picture of an animation that there isn't", make.png([], [pngChunk("fdAT", four(1), secret)])],
  [
    "rows below the last one of a moving picture",
    make.png(
      [pngChunk("acTL", four(2), four(0)), control(0)],
      [control(1), pngChunk("fdAT", four(2), deflateSync(join(row, latin(secret))))],
    ),
    "refused",
  ],
  [
    "the end of what says when a picture shows",
    make.png(
      [pngChunk("acTL", four(2), four(0)), control(0)],
      [pngChunk("fcTL", secret.repeat(3)), pngChunk("fdAT", four(2), make.pixels)],
    ),
    "refused",
  ],
]

/** The see-through sample has a header, how see-through it is, and its pixels. */
const lossy = make.transparent.subarray(find(make.transparent, "VP8 "))
const transparency = make.transparent.subarray(
  find(make.transparent, "ALPH"),
  find(make.transparent, "VP8 "),
)
const size = make.transparent.subarray(24, 30)
const about = (flags: number, reserved = "\0\0\0") =>
  webpChunk("VP8X", Uint8Array.of(flags), reserved, size)
const oddTransparency = new Uint8Array(transparency)
oddTransparency[8] = (oddTransparency[8] ?? 0) | 0xc0
const small = (flags: number) => webpChunk("VP8X", Uint8Array.of(flags), new Uint8Array(9))

const webps: Case[] = [
  ["bits of the header that mean nothing", webpFile(about(0xc1, short), lossy)],
  [
    "the end of the header",
    webpFile(webpChunk("VP8X", Uint8Array.of(0, 0, 0, 0), size, secret), lossy),
    "refused",
  ],
  [
    "a second picture",
    webpFile(small(0), make.webpPixels, webpChunk("VP8L", make.webpPixels.subarray(8), secret)),
  ],
  [
    "how see-through a picture is that says so itself",
    webpFile(small(16), webpChunk("ALPH", secret), make.webpPixels),
  ],
  [
    "settings of an animation that there isn't",
    webpFile(small(0), webpChunk("ANIM", "Zq7Hid"), make.webpPixels),
  ],
  [
    "pictures of an animation that there isn't",
    webpFile(small(0), make.webpPixels, webpChunk("ANMF", secret.repeat(3))),
  ],
  [
    "the background of an animation",
    webpFile(
      small(2),
      webpChunk("ANIM", "Zq7H\0\0"),
      webpChunk("ANMF", new Uint8Array(16), make.webpPixels),
    ),
  ],
  [
    "a chunk with an unusual name",
    webpFile(small(0), webpChunk("\0\x01\x02\x03", secret), make.webpPixels),
  ],
  [
    "a color profile that no header speaks of",
    webpFile(webpChunk("ICCP", secret), make.webpPixels),
  ],
]

/** The sample's color profile with something else in place of some of its bytes. */
const profileWith = (start: number, value: string): Bytes => {
  const profile = make.profile("Display P3")
  profile.set(latin(value), start)
  return profile
}

const tagAt = (name: string): number =>
  viewOf(make.profile("Display P3")).getUint32(find(make.profile("Display P3"), name) + 4)

const profiles: Case[] = (
  [
    ["who made it, and with what", 4, "Zq7H"],
    ["when it was made", 24, "Zq7Hidden!!!"],
    ["for what kind of computer", 40, "Zq7H"],
    ["marks that nothing goes by", 44, "Zq7H"],
    ["the maker and model of a device", 48, "Zq7HZq7H"],
    ["what the device is like", 56, "Zq7HZq7H"],
    ["what to do with colors that don't fit", 64, "Zq7H"],
    ["which white all colors refer to", 68, "Zq7HZq7HZq7H"],
    ["who wrote it, its number, and what is left empty", 80, "Zq7HZq7HZq7HZq7HZq7HZq7HZq7H"],
    ["the empty part of a color", tagAt("rXYZ") + 4, "Zq7H"],
    ["the empty part of a curve", tagAt("rTRC") + 4, "Zq7H"],
    ["what fills up the space behind a curve", tagAt("rTRC") + 14, "Zq"],
  ] as const
).map(([where, start, value]) => [
  where,
  make.withSegments(segment(0xe2, "ICC_PROFILE\0\x01\x01", profileWith(start, value))),
])

const box = (type: string, ...data: (Uint8Array | string)[]): Bytes => {
  const content = join(...data.map((part) => (typeof part === "string" ? latin(part) : part)))
  return join(four(content.length + 8), latin(type), content)
}

const boxAt = (parts: Uint8Array, type: string): Uint8Array =>
  boxesIn(parts).find((part) => part.type === type)?.data ?? new Uint8Array()

const meta = boxAt(make.plainHeic, "meta").subarray(4)
const red = boxAt(make.plainHeic, "mdat")
const setup = boxAt(boxAt(boxAt(meta, "iprp"), "ipco"), "hvcC")

type Heic = {
  start?: string
  handler?: string
  /** Behind the number of the main picture, and behind the lists of parts and of their places. */
  main?: string
  name?: string
  list?: string
  setup?: Uint8Array
  size?: string
  properties?: Uint8Array[]
  inside?: Uint8Array[]
  data?: Uint8Array
  behind?: Uint8Array[]
}

/** The sample HEIC, with more in the places that are given. */
const heic = (own: Heic = {}): Bytes => {
  const { data = red, properties = [], inside = [], behind = [] } = own
  const start = box("ftyp", "heic", own.start ?? "\0\0\0\0", "mif1heic")
  const all = [
    box("hvcC", own.setup ?? setup),
    box("ispe", four(0), four(64), four(64), own.size ?? ""),
    ...properties,
  ]
  return join(
    start,
    box("mdat", data),
    box(
      "meta",
      four(0),
      box("hdlr", four(0), own.handler ?? "\0\0\0\0", "pict", new Uint8Array(12), "\0"),
      box("pitm", four(0), two(1), own.main ?? ""),
      box(
        "iinf",
        four(0),
        two(1),
        box("infe", four(0x02000000), two(1), two(0), "hvc1", own.name ?? "\0"),
      ),
      box(
        "iloc",
        four(0),
        two(0x4400),
        two(1),
        two(1),
        two(0),
        two(1),
        four(start.length + 8),
        four(data.length),
        own.list ?? "",
      ),
      box(
        "iprp",
        box("ipco", ...all),
        box(
          "ipma",
          four(0),
          four(1),
          two(1),
          Uint8Array.from([all.length, ...all.keys()], (value, index) =>
            index === 0 ? value : value + 1,
          ),
        ),
      ),
      ...inside,
    ),
    ...behind,
  )
}

/** A unit of a compressed picture, after its length. */
const unit = (kind: number, layer = 0, content = secret): Bytes =>
  join(
    four(content.length + 2),
    Uint8Array.of((kind << 1) | (layer >> 5), ((layer & 31) << 3) | 1),
    latin(content),
  )

const oddSetup = join(setup)
oddSetup.set(latin("Zq7H"), 13)
const oddNeeds = join(setup)
oddNeeds.set(latin("Zq7H"), 6)

const heics: Case[] = [
  ["the version of its brand", heic({ start: "Zq7H" })],
  ["what kind of file it is", heic({ handler: "Zq7H" })],
  ["the end of the main picture's number", heic({ main: secret })],
  ["the name of a picture", heic({ name: `${secret}\0` })],
  ["the end of a list entry", heic({ name: `\0${secret}` })],
  ["the end of the list of places", heic({ list: secret })],
  ["empty space inside the lists", heic({ inside: [box("free", secret)] })],
  [
    "another place for the data",
    heic({ inside: [box("dinf", box("dref", four(0), four(1), box("url ", four(0), secret)))] }),
  ],
  [
    "a group of pictures",
    heic({ inside: [box("grpl", box("altr", four(0), four(1), four(1), four(1), secret))] }),
  ],
  ["a list that nobody knows", heic({ inside: [box("zqxx", secret)] })],
  ["the end of the size", heic({ size: secret })],
  ...(
    [
      ["irot", "Z"],
      ["irot", `\x01${secret}`],
      ["imir", `\x01${secret}`],
      ["clap", join(...[60, 1, 60, 1, 0, 1, 0, 1].map(four), latin(secret))],
      ["pixi", `\0\0\0\0\x03\b\b\b${secret}`],
      ["pasp", join(four(5), four(5))],
      ["pasp", join(number, number)],
      ["pasp", `\0\0\0\x01\0\0\0\x01${secret}`],
      ["lsel", `\0\0${secret}`],
      ["clli", number],
      ["mdcv", secret.repeat(3)],
      ["cclv", `\x3c${secret.repeat(5)}`],
      ["colr", `nclx\0\x01\0\x0d\0\x06\x80${secret}`],
      ["colr", "nclxZq7Hid\x80"],
      ["colr", `nclc${secret}`],
      ["auxC", `\0\0\0\0urn:mpeg:hevc:2015:auxid:1\0${secret}`],
      ["udes", `\0\0\0\0en\0${secret}\0\0\0`],
      ["altt", `\0\0\0\0${secret}\0en\0`],
      ["rloc", `\0\0\0\0${secret}`],
      ["uuid", `0123456789abcdef${secret}`],
    ] as [string, string | Uint8Array][]
  ).map(([type, data]): Case => [
    `a property of the kind ${type}: ${JSON.stringify(typeof data === "string" ? data : [...data].slice(0, 9))}`,
    heic({ properties: [box(type, data)] }),
  ]),
  ["what a decoder should know, in bits that are always set", heic({ setup: oddSetup })],
  ["what a decoder should be able to do", heic({ setup: oddNeeds })],
  ["the end of what a decoder should know", heic({ setup: join(setup, latin(secret)) })],
  ...[10, 22, 24, 31, 35, 38, 39, 40, 41, 48, 63].map((kind): Case => [
    `a unit of the picture of the kind ${kind}`,
    heic({ data: join(unit(kind), red) }),
  ]),
  ["a layer that no decoder shows", heic({ data: join(red, unit(20, 1)) })],
  ["a second picture in the same place", heic({ data: join(red, unit(20, 0, `\u0080${secret}`)) })],
  ["empty space behind it", heic({ behind: [box("free", secret)] })],
  ["a second list of everything", heic({ behind: [box("meta", secret)] })],
  ["more data that belongs to nothing", heic({ behind: [box("mdat", secret)] })],
]

const all: [format: string, plain: Uint8Array, cases: Case[]][] = [
  ["JPG", jpg, jpegs],
  ["PNG", make.png(), pngs],
  ["WebP", make.plainWebp, webps],
  [
    "color profile",
    make.withSegments(segment(0xe2, "ICC_PROFILE\0\x01\x01", make.profile("Display P3"))),
    profiles,
  ],
  ["HEIC", heic(), heics],
]

describe.each(all)("something hidden in a %s", (format, plain, cases) => {
  context.each(cases)("in %s", (_, photo, answer) => {
    it(
      answer === "refused" ? "gets it refused" : "is taken out, and the page says so",
      async () => {
        expect(isSame(photo, plain)).toBe(false)
        if (answer === "refused") {
          await expect(look(photo)).rejects.toThrow("damaged")
          await expect(cleanPhoto(photo)).rejects.toThrow("damaged")
          return
        }
        const { bytes, removed } = await cleanPhoto(photo)
        expect(removed).not.toEqual([])
        expect(make.isIn(bytes, short)).toBe(false)
        const again = await cleanPhoto(bytes)
        expect(again.removed).toEqual([])
        expect(again.bytes).toEqual(bytes)
        // Whatever was there, nothing of it makes a difference to the new file.
        if (format === "color profile") expect(bytes).toEqual((await cleanPhoto(plain)).bytes)
      },
    )
  })
})

describe("bits of a WebP that mean nothing, next to how its see-through parts are packed", () => {
  it("are taken out", async () => {
    const { bytes, removed } = await cleanPhoto(webpFile(about(16), oddTransparency, lossy))
    expect(removed).toEqual([{ kind: "other" }])
    expect(bytes).toEqual((await cleanPhoto(make.transparent)).bytes)
    expect(bytes).toEqual(make.transparent)
  })
})

describe("what follows the last pixel inside the compressed picture of a WebP", () => {
  it("isn't noticed, as the product document says", async () => {
    const { bytes } = await cleanPhoto(
      webpFile(webpChunk("VP8 ", lossy.subarray(8, 8 + viewOf(lossy).getUint32(4, true)), secret)),
    )
    expect(make.isIn(bytes, secret)).toBe(true)
  })
})
