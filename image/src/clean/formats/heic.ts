import { four, isSame, join, latin, text, two, viewOf } from "../bytes.ts"
import { Refusal, type Piece, type Split } from "../split.ts"
import { box, boxesIn, reader, versioned, type Box } from "./boxes.ts"
import { alpha, bright, isBright, purposeOf, writers } from "./heicProperties.ts"
import { cleanSetup, cleanUnits, type Cut, type Setup } from "./hevc.ts"

/** The parts of a HEIC are items: tiles, whole pictures, EXIF and so on. */
type Item = {
  id: number
  type: string
  hidden: boolean
  /** The kind of content, for one that isn't a picture. */
  content: string
  named: boolean
  /** Whether it holds more than that. */
  odd: boolean
}

type Place = { inside: boolean; extents: { start: number; length: number }[] }
type Link = { type: string; from: number; to: number[] }
type Use = { index: number; essential: boolean }

const flagsOf = (data: Uint8Array): number => viewOf(data).getUint32(0) & 0xffffff

const readItem = ({ data }: Box): Item => {
  const read = reader(data)
  const version = read.number(1)
  if (version < 2) throw new Refusal("damaged")
  read.number(1)
  read.number(2)
  const id = read.number(version === 2 ? 2 : 4)
  // An item that is locked can't be looked into.
  if (read.number(2) !== 0) throw new Refusal("damaged")
  const type = read.letters(4)
  const named = read.word() !== ""
  const content = type === "mime" ? read.word() : ""
  return {
    id,
    type,
    hidden: (flagsOf(data) & 1) === 1,
    content,
    named,
    odd: flagsOf(data) > 1 || !read.isDone(),
  }
}

const readItems = (data: Uint8Array): Item[] =>
  boxesIn(data.subarray(data[0] === 0 ? 6 : 8)).map(readItem)

const readPlaces = (data: Uint8Array): { places: Map<number, Place>; odd: boolean } => {
  const read = reader(data)
  const version = read.number(1)
  read.number(1)
  read.number(2)
  const sizes = read.number(2)
  const [offset, length, base, index] = [12, 8, 4, 0].map((shift) => (sizes >> shift) & 15)
  // Without numbers for them, a few bytes could claim any amount of places.
  if (!offset || !length) throw new Refusal("damaged")
  const places = new Map<number, Place>()
  const count = read.number(version < 2 ? 2 : 4)
  for (let item = 0; item < count; item += 1) {
    const id = read.number(version < 2 ? 2 : 4)
    const method = version === 0 ? 0 : read.number(2) & 15
    // Its content is in another file, or in another item.
    if (read.number(2) !== 0 || method > 1) throw new Refusal("damaged")
    const from = read.number(base ?? 0)
    const extents = Array.from({ length: read.number(2) }, () => {
      if (version > 0) read.number(index ?? 0)
      return { start: from + read.number(offset ?? 0), length: read.number(length ?? 0) }
    })
    places.set(id, { inside: method === 1, extents })
  }
  return { places, odd: flagsOf(data) !== 0 || !read.isDone() }
}

const readLinks = (data: Uint8Array | undefined): Link[] => {
  if (data === undefined) return []
  const size = data[0] === 0 ? 2 : 4
  return boxesIn(data.subarray(4)).map(({ type, data: link }) => {
    const read = reader(link)
    const from = read.number(size)
    return { type, from, to: Array.from({ length: read.number(2) }, () => read.number(size)) }
  })
}

/** Which properties, such as the size, belong to which item. They are counted from 1. */
const readUses = (boxes: readonly Box[]): Map<number, Use[]> => {
  const uses = new Map<number, Use[]>()
  for (const { data } of boxes) {
    const read = reader(data)
    const version = read.number(1)
    const size = (read.number(1), read.number(2) & 1) === 1 ? 2 : 1
    const count = read.number(4)
    for (let item = 0; item < count; item += 1) {
      const id = read.number(version === 0 ? 2 : 4)
      const own = Array.from({ length: read.number(1) }, () => {
        const value = read.number(size)
        const mark = size === 2 ? 0x8000 : 0x80
        return { index: value & (mark - 1), essential: (value & mark) !== 0 }
      })
      // Only the first list for an item counts.
      if (!uses.has(id)) uses.set(id, own)
    }
  }
  return uses
}

const pictures = new Set(["hvc1", "grid", "iden", "iovl", "tmap"])

/** What a further picture is for, by the name that its maker gave it. */
const describeAuxiliary = (name: string): Piece => {
  if (/gainmap/i.test(name)) return { kind: "gain" }
  if (/depth|disparity|matte|auxid:2$/i.test(name)) return { kind: "depth" }
  return { kind: "other" }
}

/** What a file with one still picture can say it conforms to. */
const stills = new Set("heic heix mif1 mif2 miaf MiHB MiHA MiHE".split(" "))

const brandsIn = (data: Uint8Array): string[] => [
  text(data.subarray(0, 4)),
  ...Array.from({ length: Math.max(0, (data.length - 8) >> 2) }, (_, index) =>
    text(data.subarray(8 + index * 4, 12 + index * 4)),
  ),
]

/** Names that say what a file has. Those of parts that are gone are named by these parts. */
const usual = new Set([...stills, ..."tmap MiPr hevc hevx msf1 iso8 mp41 mp42 isom".split(" ")])

/** The start of the file, without claims about the parts that are gone. */
const brandBox = (data: Uint8Array): Uint8Array => {
  const [main = "", ...others] = brandsIn(data).map((name) => (stills.has(name) ? name : "mif1"))
  return box("ftyp", latin(main), four(0), ...[...new Set(others)].map(latin))
}

/** Whether the start of the file says more than what kind it is. */
const isOddBrand = (data: Uint8Array): boolean =>
  viewOf(data).getUint32(4) !== 0 ||
  data.length % 4 !== 0 ||
  brandsIn(data).some((name) => !usual.has(name))

const handler = join(new Uint8Array(8), latin("pict"), new Uint8Array(13))

/** The usual way to say that all of the data is in this file. */
const local = versioned("dref", 0, 0, four(1), versioned("url ", 0, 1))

const isEmpty = (bytes: Uint8Array): boolean => bytes.every((byte) => byte === 0)

/** Whether a list that isn't in the new file as it was holds something else than it should. */
const isOddList = ({ type, data }: Box): boolean => {
  if (type === "hdlr") {
    return (
      text(data.subarray(0, 24)) !== text(handler.subarray(0, 24)) || !isEmpty(data.subarray(24))
    )
  }
  if (type === "dinf") return text(data) !== text(local)
  if (type === "free" || type === "skip") return !isEmpty(data)
  if (type === "grpl") {
    // Which pictures belong together, by their numbers.
    return boxesIn(data).some(
      (group) =>
        !["altr", "ster", "eqiv"].includes(group.type) ||
        group.data.length !== 12 + viewOf(group.data).getUint32(8) * 4,
    )
  }
  return !lists.has(type)
}

/** The lists that say what the file consists of. The picture is among them, and anything else isn't. */
const lists = new Set("hdlr dinf pitm iloc iinf iref iprp idat grpl free".split(" "))

const movies = new Set(["moov", "moof"])

const describeBox = ({ type, data }: Box): Piece[] => {
  if (type === "mpvd") return [{ kind: "video" }]
  if (type === "free" || type === "skip") {
    return data.some((byte) => byte !== 0) ? [{ kind: "other" }] : []
  }
  return [{ kind: type === "uuid" || type === "jumb" ? "credentials" : "other" }]
}

/** Whether there is anything among the pictures' data that belongs to none of the items. */
const hasLeftover = (stores: readonly Box[], places: Iterable<Place>): boolean => {
  const used = [...places]
    .flatMap(({ inside, extents }) => (inside ? [] : extents))
    .toSorted((one, other) => one.start - other.start)
  return stores.some(({ start, data }) => {
    let at = start
    const isUsed = (end: number) => {
      const gap = data.subarray(at - start, Math.max(at, end) - start)
      return gap.every((byte) => byte === 0)
    }
    for (const extent of used) {
      if (extent.start < start || extent.start >= start + data.length) continue
      if (!isUsed(extent.start)) return true
      at = Math.max(at, extent.start + extent.length)
    }
    return !isUsed(start + data.length)
  })
}

const refuse = (): never => {
  throw new Refusal("damaged")
}

/** How a picture is put together from tiles. */
const readGrid = (data: Uint8Array, count: number) => {
  const read = reader(data)
  const version = read.number(1)
  const wide = (read.number(1) & 1) === 1
  const [rows, columns] = [read.number(1) + 1, read.number(1) + 1]
  const [width, height] = [read.number(wide ? 4 : 2), read.number(wide ? 4 : 2)]
  if (version !== 0 || rows * columns !== count) return refuse()
  const start = Uint8Array.of(0, wide ? 1 : 0)
  return { data: join(start, data.subarray(2, wide ? 12 : 8)), rows, columns, width, height }
}

/** How a picture is put together from others that lie on top of each other. */
const readOverlay = (data: Uint8Array, count: number): Uint8Array => {
  const read = reader(data)
  const version = read.number(1)
  const wide = (read.number(1) & 1) === 1
  // The color behind them. It may not even show, so any other than these would be suspicious.
  const isPlain = [0, 1, 2, 3].every(() => [0, 0xffff].includes(read.number(2)))
  if (version !== 0 || !isPlain) return refuse()
  read.bytes((wide ? 4 : 2) * (2 + count * 2))
  return join(
    Uint8Array.of(0, wide ? 1 : 0),
    data.subarray(2, 10 + (wide ? 4 : 2) * (2 + count * 2)),
  )
}

const none: Cut = { left: 0, right: 0, top: 0, bottom: 0 }

const plus = (one: Cut, other: Cut): Cut => ({
  left: one.left + other.left,
  right: one.right + other.right,
  top: one.top + other.top,
  bottom: one.bottom + other.bottom,
})

/** The part that shows: its size, and how far its middle is from that of the whole. */
const cutOf = (data: Uint8Array, width: number, height: number): Cut => {
  const view = viewOf(data)
  const [across = 0, down = 0, right = 0, below = 0] = [0, 8, 16, 24].map(
    (at) => view.getInt32(at) / view.getUint32(at + 4),
  )
  const [left, top] = [(width - across) / 2 + right, (height - down) / 2 + below]
  return { left, top, right: width - across - left, bottom: height - down - top }
}

/**
 * Pictures are saved in blocks of up to 64 pixels, so a few rows and columns at the right and the
 * bottom are often cut off that never were part of the photo. Nothing else needs to be.
 */
const isCropped = ({ left, right, top, bottom }: Cut): boolean =>
  left >= 1 || top >= 1 || right >= 64 || bottom >= 64

/** A file with the main picture, all that it is made of, and nothing else. */
export const splitHeic = (bytes: Uint8Array): Split => {
  const top = boxesIn(bytes, true)
  if (top.some(({ type }) => movies.has(type))) throw new Refusal("animated")
  const brand = top.find(({ type }) => type === "ftyp")
  const meta = top.find(({ type }) => type === "meta")
  if (!brand || !meta) throw new Refusal("damaged")
  const inner = boxesIn(meta.data.subarray(4))
  const find = (type: string) => inner.find((part) => part.type === type)?.data
  const [info, location, main, properties] = ["iinf", "iloc", "pitm", "iprp"].map(find)
  if (!info || !location || !main || !properties) throw new Refusal("damaged")

  const items = readItems(info)
  const byId = new Map(items.map((item) => [item.id, item]))
  const { places, odd: isOddPlace } = readPlaces(location)
  const links = readLinks(find("iref"))
  const store = find("idat")
  const groups = boxesIn(properties)
  const all = boxesIn(groups.find(({ type }) => type === "ipco")?.data ?? new Uint8Array())
  const uses = readUses(groups.filter(({ type }) => type === "ipma"))
  const madeOf = new Map(
    links.filter(({ type }) => type === "dimg").map(({ from, to }) => [from, to]),
  )

  // A picture that says how to make it brighter comes with one that is complete without that.
  const named = reader(main.subarray(4)).number(main[0] === 0 ? 2 : 4)
  const primary = byId.get(named)?.type === "tmap" ? (madeOf.get(named)?.[0] ?? named) : named

  // Parts can lie on top of each other, so that a small file has more to read than there is.
  let budget = bytes.length * 2
  const contentOf = (id: number): Uint8Array => {
    const place = places.get(id)
    if (place === undefined) return new Uint8Array()
    const from = place.inside ? store : bytes
    const parts = place.extents.map(({ start, length }) => {
      budget -= length
      // No length stands for all of it, which leaves open where the content ends.
      if (!from || length === 0 || start + length > from.length || budget < 0) {
        throw new Refusal("damaged")
      }
      return from.subarray(start, start + length)
    })
    return parts.length === 1 && parts[0] ? parts[0] : join(...parts)
  }
  const propertyOf = (id: number, type: string): Uint8Array | undefined =>
    uses
      .get(id)
      ?.map(({ index }) => all[index - 1])
      .find((property) => property?.type === type)?.data

  const sizeOf = (id: number | undefined): number[] => {
    const data = id === undefined ? undefined : propertyOf(id, "ispe")
    return data ? [viewOf(data).getUint32(4), viewOf(data).getUint32(8)] : []
  }

  // The main picture, its tiles, and what says how see-through it is.
  const kept = new Set<number>()
  const keep = (id: number) => {
    if (kept.has(id)) return
    const type = byId.get(id)?.type ?? ""
    if (!pictures.has(type) || type === "tmap") throw new Refusal("damaged")
    kept.add(id)
    if (type !== "hvc1") madeOf.get(id)?.forEach(keep)
  }
  keep(primary)
  const isAlpha = (id: number) => alpha.has(purposeOf(propertyOf(id, "auxC")))
  const transparent = new Map<number, number>()
  for (const { type, from, to } of links) {
    const target = to.find((id) => kept.has(id))
    if (type === "auxl" && target !== undefined && !kept.has(from) && isAlpha(from)) {
      transparent.set(from, target)
    }
  }
  for (const id of transparent.keys()) keep(id)

  const removed: Piece[] = []
  const linkedBy = (type: string) =>
    new Set(links.filter((link) => link.type === type).map(({ from }) => from))
  const [thumbnails, auxiliaries] = [linkedBy("thmb"), linkedBy("auxl")]
  const tiles = new Set([...madeOf.values()].flat())
  for (const { id, type, content, hidden, named: isNamed } of items) {
    if (kept.has(id)) {
      if (isNamed) removed.push({ kind: "comment" })
    } else if (type === "Exif") {
      const data = contentOf(id)
      // The first four bytes say how far away the details start.
      removed.push({ kind: "exif", data: data.subarray(4 + reader(data).number(4)) })
    } else if (type === "mime" && content === "application/rdf+xml") {
      removed.push({ kind: "xmp", data: contentOf(id) })
    } else if (thumbnails.has(id)) removed.push({ kind: "thumbnail" })
    else if (auxiliaries.has(id)) removed.push(describeAuxiliary(purposeOf(propertyOf(id, "auxC"))))
    else if (type === "tmap") removed.push({ kind: "gain" })
    else if (!pictures.has(type)) removed.push({ kind: "other" })
    else if (!tiles.has(id)) removed.push({ kind: hidden ? "other" : "picture" })
  }

  // The properties that are still in use, written anew, under their new numbers.
  const numbers = new Map<number, number>()
  const written: Uint8Array[] = []
  const setups = new Map<number, Setup>()
  const isHdr = (uses.get(primary) ?? []).some(({ index }) => {
    const property = all[index - 1]
    return property?.type === "colr" && isBright(property.data)
  })
  let colors = false
  // The parts of the lists that say more than they have to, and don't get into the new file.
  let isReset =
    isOddPlace ||
    items.some(({ id, odd }) => odd && kept.has(id)) ||
    flagsOf(main) !== 0 ||
    main.length !== (main[0] === 0 ? 6 : 8) ||
    groups.some(({ type }) => type !== "ipco" && type !== "ipma")
  const write = ({ type, data }: Box, index: number): Uint8Array | undefined => {
    if (type === "hvcC") {
      const setup = cleanSetup(data)
      setups.set(index, setup)
      if (setup.found) removed.push({ kind: "comment" })
      isReset ||= setup.odd
      return setup.data
    }
    if (bright.has(type) && !isHdr) return undefined
    const result = writers[type]?.(data)
    if (result === undefined) return undefined
    if (result.device !== undefined) removed.push({ kind: "profile", name: result.device })
    colors ||= result.colors ?? false
    isReset ||= result.changed ?? (!result.colors && !isSame(result.data, data))
    return result.data
  }
  const adopt = (property: Box, index: number): number | undefined => {
    const known = numbers.get(index)
    if (known !== undefined) return known
    const data = write(property, index)
    if (data === undefined) return undefined
    written.push(box(property.type, data))
    numbers.set(index, written.length)
    return written.length
  }
  const usesOf = (id: number): Use[] => {
    const seen = new Set<string>()
    return (uses.get(id) ?? []).flatMap(({ index, essential }) => {
      const property = all[index - 1]
      if (index === 0 || property === undefined) return []
      const { type, data } = property
      // Colors can be there as numbers and as a profile. Of all others, there is only one.
      const key = type === "colr" ? `colr${data[0] === 0x6e ? "n" : "p"}` : type
      const isTwice = seen.has(key)
      seen.add(key)
      const isOwn = type !== "hvcC" || byId.get(id)?.type === "hvc1"
      const number = isTwice || !isOwn ? undefined : adopt(property, index)
      if (number === undefined) isReset ||= type in writers || type === "hvcC"
      // Without a part that it says it can't do without, the picture would look different.
      if (number === undefined && essential) throw new Refusal("damaged")
      return number === undefined ? [] : [{ index: number, essential }]
    })
  }
  const keptItems = items.filter(({ id }) => kept.has(id))
  if (new Set(items.map(({ id }) => id)).size !== items.length) throw new Refusal("damaged")
  const newUses = keptItems.map(({ id }) => usesOf(id))
  if (all.some(({ type }) => type === "udes")) removed.push({ kind: "comment" })
  const used = new Set([...uses.values()].flat().map(({ index }) => index))
  isReset ||= all.some(
    ({ type }, index) =>
      !used.has(index + 1) || !(type in writers || ["hvcC", "udes"].includes(type)),
  )

  let noted = false
  const cuts = new Map<number, Cut>()
  const contents = keptItems.map(({ id, type }) => {
    const data = contentOf(id)
    const parts = madeOf.get(id) ?? []
    if (type === "iden") {
      if (parts.length !== 1) throw new Refusal("damaged")
      isReset ||= data.length > 0
      return { id, data: new Uint8Array() }
    }
    if (type === "iovl") {
      const overlay = readOverlay(data, parts.length)
      isReset ||= !isSame(overlay, data)
      return { id, data: overlay }
    }
    if (type !== "hvc1") {
      const grid = readGrid(data, parts.length)
      const [width = 0, height = 0] = sizeOf(parts[0])
      // Most pictures aren't as big as their tiles, as these all have the same size. But none has a
      // whole row or column too many.
      const [right, bottom] = [width * grid.columns - grid.width, height * grid.rows - grid.height]
      if (right >= width || bottom >= height) cuts.set(id, { ...none, right, bottom })
      isReset ||= !isSame(grid.data, data)
      return { id, data: grid.data }
    }
    const setup = uses.get(id)?.flatMap(({ index }) => setups.get(index) ?? [])[0]
    if (setup === undefined) throw new Refusal("damaged")
    cuts.set(id, setup.cut)
    const cleaned = cleanUnits(data, setup.size)
    noted ||= cleaned.found
    return { id, data: cleaned.data }
  })
  if (noted) removed.push({ kind: "comment" })

  // Three places can say that only a part of the picture shows.
  let cut = none
  for (let id: number | undefined = primary; id !== undefined;) {
    cut = plus(cut, cuts.get(id) ?? none)
    const [width = 0, height = 0] = sizeOf(id)
    const crop = propertyOf(id, "clap")
    if (crop) cut = plus(cut, cutOf(crop, width, height))
    id = byId.get(id)?.type === "hvc1" ? undefined : madeOf.get(id)?.[0]
  }

  if (isOddBrand(brand.data) || inner.some(isOddList) || isReset) removed.push({ kind: "other" })
  const others = top.filter(({ type }) => !["ftyp", "meta", "mdat"].includes(type))
  removed.push(...others.flatMap(describeBox))
  const isTwice = ["ftyp", "meta"].some((type) => top.filter((one) => one.type === type).length > 1)
  if (isTwice) removed.push({ kind: "leftover" })
  const stores = top.filter(({ type }) => type === "mdat")
  if (hasLeftover(stores, places.values())) removed.push({ kind: "leftover" })
  const end = top.reduce((last, { whole }) => last + whole.length, 0)
  if (end < bytes.length) removed.push({ kind: "leftover" })

  // Small parts can be next to the lists instead of among the pixels. They stay there.
  const isInside = (id: number) => places.get(id)?.inside === true
  const inside = join(...contents.filter(({ id }) => isInside(id)).map(({ data }) => data))
  const outside = contents.filter(({ id }) => !isInside(id)).map(({ data }) => data)

  // The numbers of the parts are free to choose, so they are counted from 1.
  const order = new Map(keptItems.map(({ id }, index) => [id, index + 1]))
  const number = (id: number) => two(order.get(id) ?? 0)
  const link = (type: string, from: number, to: readonly number[]) =>
    box(type, number(from), two(to.length), ...to.map(number))
  const newLinks = [
    ...keptItems.flatMap(({ id, type }) => {
      const parts = type === "hvc1" ? undefined : madeOf.get(id)
      return parts ? [link("dimg", id, parts)] : []
    }),
    ...[...transparent].map(([from, to]) => link("auxl", from, [to])),
    // Colors that are already as dark as the picture is see-through.
    ...[...transparent]
      .filter(([from, to]) =>
        links.some((one) => one.type === "prem" && one.from === to && one.to.includes(from)),
      )
      .map(([from, to]) => link("prem", to, [from])),
  ]

  const metaFor = (start: number): Uint8Array => {
    const next = { inside: 0, outside: start }
    const rows = contents.map(({ id, data }) => {
      const where = isInside(id) ? "inside" : "outside"
      const from = next[where]
      next[where] += data.length
      const method = two(where === "inside" ? 1 : 0)
      return data.length === 0
        ? join(number(id), method, two(0), two(0))
        : join(number(id), method, two(0), two(1), four(from), four(data.length))
    })
    const infos = keptItems.map(({ id, type, hidden }) =>
      versioned(
        "infe",
        2,
        hidden && id !== primary ? 1 : 0,
        number(id),
        two(0),
        latin(`${type}\0`),
      ),
    )
    const table = newUses.map((list, item) =>
      join(
        two(item + 1),
        Uint8Array.of(list.length),
        ...list.map(({ index, essential }) => two(index | (essential ? 0x8000 : 0))),
      ),
    )
    return versioned(
      "meta",
      0,
      0,
      box("hdlr", handler),
      versioned("pitm", 0, 0, number(primary)),
      versioned("iloc", 1, 0, two(0x4400), two(rows.length), ...rows),
      versioned("iinf", 0, 0, two(infos.length), ...infos),
      ...(newLinks.length > 0 ? [versioned("iref", 0, 0, ...newLinks)] : []),
      box("iprp", box("ipco", ...written), versioned("ipma", 0, 1, four(table.length), ...table)),
      ...(inside.length > 0 ? [box("idat", inside)] : []),
    )
  }
  const start = brandBox(brand.data)
  const before = start.length + metaFor(0).length + 8
  const amount = outside.reduce((sum, data) => sum + data.length, 0)
  return {
    parts: [start, metaFor(before), four(amount + 8), latin("mdat"), ...outside],
    removed,
    // It is turned by one of its properties, which isn't a note, so there is nothing to say.
    kept: {
      turned: false,
      colors,
      resolution: false,
      cropped: isCropped(cut),
      veiled: transparent.size > 0,
    },
  }
}

const brands = new Set("heic heix heim heis hevc hevx mif1 msf1".split(" "))

/** Whether this is a HEIC. Others are built the same way, such as AVIF. */
export const isHeic = (bytes: Uint8Array): boolean => {
  if (text(bytes.subarray(4, 8)) !== "ftyp") return false
  const listed = brandsIn(bytes.subarray(8, viewOf(bytes).getUint32(0)))
  return brands.has(listed[0] ?? "") && !listed.includes("avif") && !listed.includes("avis")
}
