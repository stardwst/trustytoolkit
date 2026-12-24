import { four, join, latin, text, two, viewOf } from "../bytes.ts"
import { plain } from "../profile.ts"
import { Refusal, type Piece, type Split } from "../split.ts"
import { box, boxesIn, reader, versioned, type Box } from "./boxes.ts"
import { cleanSetup, cleanUnits } from "./hevc.ts"

/** The parts of a HEIC are items: tiles, whole pictures, EXIF and so on. */
type Item = {
  id: number
  type: string
  hidden: boolean
  /** The kind of content, for one that isn't a picture. */
  content: string
  named: boolean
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
  return { id, type, hidden: (flagsOf(data) & 1) === 1, content, named }
}

const readItems = (data: Uint8Array): Item[] =>
  boxesIn(data.subarray(data[0] === 0 ? 6 : 8)).map(readItem)

const readPlaces = (data: Uint8Array): Map<number, Place> => {
  const read = reader(data)
  const version = read.number(1)
  read.number(1)
  read.number(2)
  const sizes = read.number(2)
  const [offset, length, base, index] = [12, 8, 4, 0].map((shift) => (sizes >> shift) & 15)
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
  return places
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
      uses.set(id, [...(uses.get(id) ?? []), ...own])
    }
  }
  return uses
}

/** The properties that decide what a picture looks like. */
const visible = new Set(
  "hvcC ispe irot imir clap pixi colr pasp auxC lsel clli mdcv cclv".split(" "),
)

const pictures = new Set(["hvc1", "grid", "iden", "iovl", "tmap"])

/** What says that a further picture tells how see-through the main one is. */
const alpha = new Set(["urn:mpeg:hevc:2015:auxid:1", "urn:mpeg:mpegB:cicp:systems:auxiliary:alpha"])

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

/** The start of the file, without claims about the parts that are gone. */
const brandBox = (data: Uint8Array): Uint8Array => {
  const [main = "", ...others] = brandsIn(data).map((name) => (stills.has(name) ? name : "mif1"))
  return box("ftyp", latin(main), four(0), ...[...new Set(others)].map(latin))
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

const colorOf = (data: Uint8Array): { data: Uint8Array; device?: string } | undefined => {
  const type = text(data.subarray(0, 4))
  // Colors stated as numbers: four of them.
  if (type === "nclx") return { data: data.subarray(0, 11) }
  if (type !== "prof" && type !== "rICC") return undefined
  const own = plain(data.subarray(4))
  return own && { data: join(data.subarray(0, 4), own.profile), device: own.device }
}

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
  const places = readPlaces(location)
  const links = readLinks(find("iref"))
  const store = find("idat")
  const primary = reader(main.subarray(4)).number(main[0] === 0 ? 2 : 4)
  const groups = boxesIn(properties)
  const all = boxesIn(groups.find(({ type }) => type === "ipco")?.data ?? new Uint8Array())
  const uses = readUses(groups.filter(({ type }) => type === "ipma"))

  const contentOf = (id: number): Uint8Array => {
    const place = places.get(id)
    if (place === undefined) return new Uint8Array()
    const from = place.inside ? store : bytes
    return join(
      ...place.extents.map(({ start, length }) => {
        // No length stands for all of it, which leaves open where the content ends.
        if (!from || length === 0 || start + length > from.length) throw new Refusal("damaged")
        return from.subarray(start, start + length)
      }),
    )
  }
  const propertyOf = (id: number, type: string): Uint8Array | undefined =>
    uses
      .get(id)
      ?.map(({ index }) => all[index - 1])
      .find((property) => property?.type === type)?.data
  const auxiliaryOf = (id: number): string => {
    const property = propertyOf(id, "auxC")
    return property ? reader(property.subarray(4)).word() : ""
  }

  // The main picture, its tiles, and what says how see-through it is.
  const kept = new Set<number>()
  const keep = (id: number) => {
    if (kept.has(id)) return
    if (!pictures.has(byId.get(id)?.type ?? "")) throw new Refusal("damaged")
    kept.add(id)
    links
      .filter(({ type, from }) => type === "dimg" && from === id)
      .forEach(({ to }) => to.forEach(keep))
  }
  keep(primary)
  links
    .filter(({ type, from }) => type === "auxl" && alpha.has(auxiliaryOf(from)))
    .filter(({ to }) => to.some((id) => kept.has(id)))
    .forEach(({ from }) => keep(from))

  const removed: Piece[] = []
  const linked = (id: number, type: string) =>
    links.some((link) => link.type === type && link.from === id)
  const tiles = new Set(links.filter(({ type }) => type === "dimg").flatMap(({ to }) => to))
  for (const { id, type, content, hidden, named } of items) {
    if (kept.has(id)) {
      if (named) removed.push({ kind: "comment" })
    } else if (type === "Exif") {
      const data = contentOf(id)
      // The first four bytes say how far away the details start.
      removed.push({ kind: "exif", data: data.subarray(4 + reader(data).number(4)) })
    } else if (type === "mime" && content === "application/rdf+xml") {
      removed.push({ kind: "xmp", data: contentOf(id) })
    } else if (linked(id, "thmb")) removed.push({ kind: "thumbnail" })
    else if (linked(id, "auxl")) removed.push(describeAuxiliary(auxiliaryOf(id)))
    else if (type === "tmap") removed.push({ kind: "gain" })
    else if (!pictures.has(type)) removed.push({ kind: "other" })
    else if (!tiles.has(id) && !hidden) removed.push({ kind: "picture" })
  }

  // The properties that are still in use, cleaned, under their new numbers.
  const numbers = new Map<number, number>()
  const own: Uint8Array[] = []
  const sizes = new Map<number, number>()
  let colors = false
  const adopt = (index: number): number | undefined => {
    const known = numbers.get(index)
    if (known !== undefined) return known
    const property = all[index - 1]
    if (property === undefined || !visible.has(property.type)) return undefined
    let { whole } = property
    if (property.type === "hvcC") {
      const { data, found, size } = cleanSetup(property.data)
      sizes.set(index, size)
      if (found) removed.push({ kind: "comment" })
      whole = box("hvcC", data)
    }
    if (property.type === "colr") {
      const color = colorOf(property.data)
      if (color === undefined) return undefined
      if (color.device !== undefined) removed.push({ kind: "profile", name: color.device })
      colors = true
      whole = box("colr", color.data)
    }
    own.push(whole)
    numbers.set(index, own.length)
    return own.length
  }
  const usesOf = (id: number): Use[] =>
    (uses.get(id) ?? []).flatMap(({ index, essential }) => {
      if (index === 0) return []
      const number = adopt(index)
      // Without a part that it says it can't do without, the picture would look different.
      if (number === undefined && essential) throw new Refusal("damaged")
      return number === undefined ? [] : [{ index: number, essential }]
    })
  const keptItems = items.filter(({ id }) => kept.has(id))
  const newUses = keptItems.map(({ id }) => ({ id, uses: usesOf(id) }))
  if (all.some(({ type }) => type === "udes")) removed.push({ kind: "comment" })
  else if (all.some(({ type }) => !visible.has(type))) removed.push({ kind: "other" })

  let noted = false
  const contents = keptItems.map(({ id, type }) => {
    const data = contentOf(id)
    if (type !== "hvc1") return { id, data }
    const setup = uses.get(id)?.find(({ index }) => sizes.has(index))
    if (setup === undefined) throw new Refusal("damaged")
    const cleaned = cleanUnits(data, sizes.get(setup.index) ?? 4)
    noted ||= cleaned.found
    return { id, data: cleaned.data }
  })
  if (noted) removed.push({ kind: "comment" })

  if (inner.some(({ type }) => !lists.has(type))) removed.push({ kind: "other" })
  const others = top.filter(({ type }) => !["ftyp", "meta", "mdat"].includes(type))
  removed.push(...others.flatMap(describeBox))
  const stores = top.filter(({ type }) => type === "mdat")
  if (hasLeftover(stores, places.values())) removed.push({ kind: "leftover" })
  const end = top.reduce((last, { whole }) => last + whole.length, 0)
  if (end < bytes.length) removed.push({ kind: "leftover" })

  // Small parts can be next to the lists instead of among the pixels. They stay there.
  const isInside = (id: number) => places.get(id)?.inside === true
  const inside = join(...contents.filter(({ id }) => isInside(id)).map(({ data }) => data))
  const outside = contents.filter(({ id }) => !isInside(id)).map(({ data }) => data)

  const metaFor = (start: number): Uint8Array => {
    const next = { inside: 0, outside: start }
    const rows = contents.map(({ id, data }) => {
      const where = isInside(id) ? "inside" : "outside"
      const from = next[where]
      next[where] += data.length
      const method = two(where === "inside" ? 1 : 0)
      return data.length === 0
        ? join(four(id), method, two(0), two(0))
        : join(four(id), method, two(0), two(1), four(from), four(data.length))
    })
    const wide = keptItems.some(({ id }) => id > 0xffff)
    const number = (id: number) => (wide ? four(id) : two(id))
    const newLinks = links.flatMap(({ type, from, to }) => {
      const targets = to.filter((id) => kept.has(id))
      return kept.has(from) && targets.length > 0 && ["dimg", "auxl", "prem"].includes(type)
        ? [box(type, number(from), two(targets.length), ...targets.map(number))]
        : []
    })
    const infos = keptItems.map(({ id, type, hidden }) =>
      versioned("infe", wide ? 3 : 2, hidden ? 1 : 0, number(id), two(0), latin(`${type}\0`)),
    )
    const table = newUses.map(({ id, uses: list }) =>
      join(
        number(id),
        Uint8Array.of(list.length),
        ...list.map(({ index, essential }) => two(index | (essential ? 0x8000 : 0))),
      ),
    )
    return versioned(
      "meta",
      0,
      0,
      versioned("hdlr", 0, 0, four(0), latin("pict"), new Uint8Array(13)),
      versioned("pitm", wide ? 1 : 0, 0, number(primary)),
      versioned("iloc", 2, 0, two(0x4400), four(rows.length), ...rows),
      versioned("iinf", 0, 0, two(infos.length), ...infos),
      ...(newLinks.length > 0 ? [versioned("iref", wide ? 1 : 0, 0, ...newLinks)] : []),
      box(
        "iprp",
        box("ipco", ...own),
        versioned("ipma", wide ? 1 : 0, 1, four(table.length), ...table),
      ),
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
    kept: { turned: false, colors },
  }
}

const brands = new Set("heic heix heim heis hevc hevx mif1 msf1".split(" "))

/** Whether this is a HEIC. Others are built the same way, such as AVIF. */
export const isHeic = (bytes: Uint8Array): boolean => {
  if (text(bytes.subarray(4, 8)) !== "ftyp") return false
  const listed = brandsIn(bytes.subarray(8, viewOf(bytes).getUint32(0)))
  return brands.has(listed[0] ?? "") && !listed.includes("avif") && !listed.includes("avis")
}
