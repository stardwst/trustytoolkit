import { createRequire } from "node:module"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { find, four, join, latin, two, type Bytes } from "./bytes.ts"
import { readAll } from "./exiftool.ts"
import { exif, isIn, plainHeic, plainJpeg, profile, secret, xmp } from "./fixtures.ts"
import { cleanSetup } from "./formats/hevc.ts"
import { cleanPhoto } from "./photo.ts"

const box = (type: string, ...data: (Uint8Array | string)[]): Bytes => {
  const content = join(...data.map((part) => (typeof part === "string" ? latin(part) : part)))
  return join(four(content.length + 8), latin(type), content)
}

const list = (type: string, start: number, ...data: (Uint8Array | string)[]): Bytes =>
  box(type, four(start), ...data)

const partOf = (type: string): Bytes => {
  const start = find(plainHeic, type) - 4
  const size = new DataView(plainHeic.buffer).getUint32(start)
  return plainHeic.slice(start, start + size)
}

/** The compressed picture of the sample: 64 by 64 pixels of red. */
const red = partOf("mdat").subarray(8)
const setup = partOf("hvcC").subarray(8)

/** A message for a maker's own use, as encoders put their name and settings into one. */
const message = join(
  Uint8Array.of(39 << 1, 1, 5, 16 + secret.length),
  new Uint8Array(16),
  latin(secret),
  Uint8Array.of(0x80),
)

const notedSetup = join(
  setup.subarray(0, 22),
  Uint8Array.of((setup[22] ?? 0) + 1),
  setup.subarray(23),
  Uint8Array.of(39),
  two(1),
  two(message.length),
  message,
)

type Item = {
  type: string
  data: Uint8Array
  /** By the numbers below. */
  properties?: number[]
  hidden?: boolean
  name?: string
  content?: string
  inside?: boolean
}

const auxiliary = (name: string): Bytes => list("auxC", 0, `${name}\0`)

/** Counted from 1, as the items refer to them. */
const properties = [
  box("hvcC", notedSetup),
  list("ispe", 0, four(64), four(64)),
  list("ispe", 0, four(128), four(64)),
  box("irot", Uint8Array.of(3)),
  box("colr", "prof", profile()),
  auxiliary("urn:mpeg:hevc:2015:auxid:1"),
  auxiliary("urn:com:apple:photo:2020:aux:hdrgainmap"),
  auxiliary("urn:mpeg:hevc:2015:auxid:2"),
  list("udes", 0, "en\0", `${secret}\0`, "\0", "\0"),
  box("zqxx", secret),
]

/** Two tiles side by side. */
const grid = Uint8Array.of(0, 0, 0, 1, 0, 128, 0, 64)

const noted = join(four(message.length), message, red)

const picture: Item[] = [
  { type: "hvc1", data: noted, properties: [1, 2], hidden: true, name: secret },
  { type: "hvc1", data: red, properties: [1, 2], hidden: true },
  { type: "grid", data: grid, properties: [3, 4, 5, 9, 10], inside: true },
  { type: "hvc1", data: red, properties: [1, 2, 6], hidden: true },
]

const hidden: Item[] = [
  { type: "hvc1", data: red, properties: [1, 2] },
  { type: "hvc1", data: red, properties: [1, 2, 7], hidden: true },
  { type: "hvc1", data: red, properties: [1, 2, 8], hidden: true },
  {
    type: "Exif",
    data: join(four(0), exif({ orientation: 6, thumbnail: plainJpeg })),
    hidden: true,
  },
  { type: "mime", data: latin(xmp()), content: "application/rdf+xml", hidden: true },
  { type: "mime", data: latin(xmp()), content: "application/rdf+xml", inside: true },
  { type: "hvc1", data: red, properties: [1, 2] },
  { type: "zqxx", data: latin(secret) },
]

const links = [box("dimg", two(3), two(2), two(1), two(2)), box("auxl", two(4), two(1), two(3))]

const hiddenLinks = [
  box("thmb", two(5), two(1), two(3)),
  box("auxl", two(6), two(1), two(3)),
  box("auxl", two(7), two(1), two(3)),
  box("cdsc", two(8), two(1), two(3)),
  box("cdsc", two(9), two(1), two(6)),
]

type Extra = {
  items?: Item[]
  links?: Bytes[]
  between?: string
  after?: Uint8Array[]
  /** The compressed picture of the second tile. */
  tile?: Uint8Array
  /** The width, height, and how far its middle is moved to the right and down. */
  crop?: number[]
}

/** Puts a HEIC together. Items count from 1, and the third is the main one. */
const heic = ({
  items: more = [],
  links: others = [],
  between = "",
  after = [],
  tile = red,
  crop,
}: Extra = {}) => {
  const clap = crop && box("clap", ...crop.flatMap((value) => [four(value), four(1)]))
  const all = clap ? [...properties.slice(0, -1), clap] : properties
  const items = [...picture.with(1, { ...picture[1], type: "hvc1", data: tile }), ...more]
  const start = box("ftyp", "heic\0\0\0\0mif1heic")
  const inner = (offset: number): Bytes => {
    const next = { inside: 0, outside: offset }
    const places = items.map(({ data, inside }, index) => {
      const where = inside ? "inside" : "outside"
      const from = next[where]
      next[where] += data.length + (inside ? 0 : between.length)
      const method = two(inside ? 1 : 0)
      return join(two(index + 1), method, two(0), two(1), four(from), four(data.length))
    })
    return list(
      "meta",
      0,
      list("hdlr", 0, four(0), "pict", new Uint8Array(12), `${secret}\0`),
      list("pitm", 0, two(3)),
      list("iloc", 0x01000000, two(0x4400), two(items.length), ...places),
      list(
        "iinf",
        0,
        two(items.length),
        ...items.map(({ type, name = "", content, hidden: isHidden }, index) =>
          list(
            "infe",
            0x02000000 + (isHidden ? 1 : 0),
            two(index + 1),
            two(0),
            `${type}${name}\0${content === undefined ? "" : `${content}\0`}`,
          ),
        ),
      ),
      list("iref", 0, ...links, ...others),
      box(
        "iprp",
        box("ipco", ...all),
        list(
          "ipma",
          0,
          four(items.length),
          ...items.map(({ properties: own = [] }, index) =>
            join(
              two(index + 1),
              Uint8Array.of(own.length),
              // What sets up the decoder and turns the picture can't be done without.
              Uint8Array.from(own, (number) => ([1, 4].includes(number) ? 128 : 0) | number),
            ),
          ),
        ),
      ),
      box("idat", ...items.filter(({ inside }) => inside).map(({ data }) => data)),
    )
  }
  const offset = start.length + inner(0).length + 8
  const outside = items.filter(({ inside }) => !inside).flatMap(({ data }) => [data, between])
  return join(start, inner(offset), box("mdat", ...outside), ...after)
}

type Decoded = {
  get_width: () => number
  get_height: () => number
  display: (
    target: { data: Uint8ClampedArray; width: number; height: number },
    done: (result: { data: Uint8ClampedArray } | null) => void,
  ) => void
}

const { HeifDecoder } = createRequire(import.meta.url)("libheif-js/wasm-bundle") as {
  HeifDecoder: new () => { decode: (bytes: Uint8Array) => Decoded[] }
}

/** The pictures in a file as another program sees them. */
const decode = (bytes: Uint8Array) =>
  Promise.all(
    new HeifDecoder().decode(bytes).map(async (image) => {
      const [width, height] = [image.get_width(), image.get_height()]
      const target = { data: new Uint8ClampedArray(width * height * 4), width, height }
      const result = await new Promise<{ data: Uint8ClampedArray } | null>((resolve) => {
        image.display(target, resolve)
      })
      if (result === null) throw new Error("The picture can't be decoded.")
      return { width, height, data: [...result.data] }
    }),
  )

const full = heic({
  items: hidden,
  links: hiddenLinks,
  between: secret,
  after: [
    box("free", secret),
    box("uuid", "0123456789abcdef", secret),
    box("mpvd", four(16), "ftypmp42", secret),
    latin(secret),
  ],
})

describe("a HEIC with all that can be hidden in one", () => {
  it("only has its main picture afterwards", async () => {
    const { bytes, removed } = await cleanPhoto(full)
    // All kinds that a file can have, apart from those that only a JPG or PNG has.
    expect([...new Set(removed.map(({ kind }) => kind))].toSorted()).toEqual([
      ..."comment credentials depth exif gain leftover other picture profile".split(" "),
      ..."thumbnail video xmp".split(" "),
    ])
    expect(isIn(bytes, secret)).toBe(false)
    expect(isIn(bytes, "Zq7H")).toBe(false)
    expect((await cleanPhoto(bytes)).bytes).toEqual(bytes)
    expect((await cleanPhoto(bytes)).removed).toEqual([])
  })

  it("is the same as one that never had it", async () => {
    expect((await cleanPhoto(full)).bytes).toEqual((await cleanPhoto(heic())).bytes)
  })

  it("looks the same to a decoder: turned, with its tiles and see-through parts", async () => {
    const { bytes } = await cleanPhoto(full)
    const [[before], after] = [await decode(full), await decode(bytes)]
    expect(before).toMatchObject({ width: 64, height: 128 })
    expect(after).toHaveLength(1)
    expect(after[0]).toEqual(before)
    // How see-through the picture is comes from a picture of its own, which is red and so half dark.
    expect(before?.data[3]).toBeLessThan(255)
  })

  it("has nothing that ExifTool would find", async () => {
    const [before = {}, after = {}] = readAll("heic", full, (await cleanPhoto(full)).bytes)
    const isKnown = (name: string) => /^(File|QuickTime|Meta|ICC-header|ICC_Profile):/.test(name)
    expect(Object.keys(before).every(isKnown)).toBe(false)
    expect(Object.keys(after).every(isKnown)).toBe(true)
    expect(JSON.stringify(after)).not.toContain(secret)
  })
})

describe("a HEIC that moves", () => {
  it("is refused, as only its first picture would be left", async () => {
    await expect(cleanPhoto(join(plainHeic, box("moov", secret)))).rejects.toThrow("animated")
  })
})

describe("a HEIC that says it needs something unknown", () => {
  context("when that belongs to the main picture", () => {
    it("is refused, rather than handed back looking different", async () => {
      const photo = heic()
      // The mark that a property is essential, on the unknown one of the third item.
      const row = join(two(3), Uint8Array.of(5, 3, 132, 5, 9, 10))
      photo[find(photo, String.fromCharCode(...row)) + row.length - 1] = 128 | 10
      await expect(cleanPhoto(photo)).rejects.toThrow("damaged")
    })
  })
})

/** Writes numbers of any amount of bits one after another, as bytes. */
const bitsOf = (...numbers: [value: number, size: number][]): Bytes => {
  const bits = numbers.map(([value, size]) => value.toString(2).padStart(size, "0")).join("")
  return Uint8Array.from({ length: Math.ceil(bits.length / 8) }, (_, index) =>
    Number.parseInt(bits.slice(index * 8, index * 8 + 8).padEnd(8, "0"), 2),
  )
}

/** A number with as many zeros in front as it has further bits. */
const free = (value: number): [number, number] => {
  const size = (value + 1).toString(2).length
  return [value + 1, size * 2 - 1]
}

describe("a HEIC that is partly see-through", () => {
  it("is said to be, as the whole picture can still be under it", async () => {
    expect((await cleanPhoto(heic())).kept.veiled).toBe(true)
    // One for something else, such as extra brightness, isn't meant.
    const other = heic()
    const at = find(other, "urn:mpeg:hevc:2015:auxid:1")
    other[at + 25] = "2".codePointAt(0) ?? 0
    expect((await cleanPhoto(other)).kept.veiled).toBe(false)
  })
})

describe("a HEIC of which only a part shows", () => {
  const isCropped = async (photo: Uint8Array) => (await cleanPhoto(photo)).kept.cropped

  it("is said to be cropped if its size is cut at the left or the top, or by much", async () => {
    expect(await isCropped(heic())).toBe(false)
    expect(await isCropped(heic({ crop: [120, 60, 2, 0] }))).toBe(true)
    expect(await isCropped(heic({ crop: [120, 60, 0, 2] }))).toBe(true)
    expect(await isCropped(heic({ crop: [64, 64, -32, 0] }))).toBe(true)
  })

  it("isn't if only the last few rows and columns are cut, which fill up the blocks", async () => {
    expect(await isCropped(heic({ crop: [120, 60, -4, -2] }))).toBe(false)
  })

  it("is said to be cropped if it has whole tiles that don't show", async () => {
    const photo = heic()
    const at = find(photo, String.fromCharCode(...grid))
    photo[at + 5] = 100
    expect(await isCropped(photo)).toBe(false)
    photo[at + 5] = 64
    expect(await isCropped(photo)).toBe(true)
  })

  it("is found to be if its compressed picture says so itself", () => {
    // The size, and then how many pixels are cut at each side, counted in twos.
    const sequence = join(
      Uint8Array.of(33 << 1, 1),
      bitsOf([0, 4], [0, 3], [1, 1], ...Array.from({ length: 12 }, (): [number, number] => [7, 8])),
    )
    const numbers = [0, 1, 256, 128].map(free)
    const cut: [number, number][] = [[1, 1], ...[3, 40, 5, 6].map(free), ...[0, 0].map(free)]
    const unit = join(sequence, bitsOf(...numbers, ...cut, [1, 1]))
    const only = join(Uint8Array.of(1, 33), two(1), two(unit.length), unit)
    const result = cleanSetup(join(setup.subarray(0, 22), only))
    expect(result.cut).toEqual({ left: 6, right: 80, top: 10, bottom: 12 })
    expect(result.found).toBe(false)
  })
})

describe("what follows the last pixel inside the compressed picture of a HEIC", () => {
  it("isn't noticed, as the product document says", async () => {
    const tile = join(four(red.length - 4 + secret.length), red.subarray(4), latin(secret))
    const { bytes } = await cleanPhoto(heic({ tile }))
    expect(isIn(bytes, secret)).toBe(true)
  })
})
