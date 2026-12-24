import { inflateSync } from "node:zlib"

/** A value of a PDF. Names start with a slash, and `12 0 R` leads to an object. */
export type Value = number | string | Value[] | Dict
export type Dict = { [key: string]: Value }

const token =
  /\s*(?<token><<|>>|\[|\]|\/[^\s/<>[\]()]*|\d+ \d+ R\b|[-+]?(?:\d+\.?\d*|\.\d+)|\((?:\\[^]|[^\\()])*\)|<[\dA-Fa-f\s]*>|true|false|null)/y

/** Reads the value that a text starts with, and forgives nothing. */
const parse = (text: string): Value => {
  let place = 0
  const next = (): string => {
    token.lastIndex = place
    const found = token.exec(text)?.groups?.token
    if (found === undefined) throw new Error(`Not a PDF's value: ${text.slice(place, place + 40)}`)
    place = token.lastIndex
    return found
  }
  const listTo = (end: string): Value[] => {
    const values: Value[] = []
    for (let start = next(); start !== end; start = next()) values.push(valueOf(start))
    return values
  }
  const valueOf = (start: string): Value => {
    if (start === "[") return listTo("]")
    if (start !== "<<")
      return /^[-+.\d]/.test(start) && !start.endsWith("R") ? Number(start) : start
    const values = listTo(">>")
    const dict: Dict = {}
    for (let index = 0; index < values.length; index += 2) {
      const [key, value] = values.slice(index, index + 2)
      if (typeof key !== "string" || value === undefined || key in dict) {
        throw new Error(`A dictionary is wrong at ${String(key)}.`)
      }
      dict[key] = value
    }
    return dict
  }
  return valueOf(next())
}

export const isDict = (value: Value | undefined): value is Dict =>
  typeof value === "object" && !Array.isArray(value)

/** Every object of a file by what leads to it, also those that are compressed together. */
const objectsOf = (file: string): Map<string, string> => {
  const objects = new Map<string, string>()
  for (const [, number, content = ""] of file.matchAll(/(?<!\d)(\d+) 0 obj\s([^]*?)\sendobj/g)) {
    objects.set(`${number} 0 R`, content)
    if (!content.includes("/ObjStm")) continue
    const packed = /stream\r?\n([^]*?)\r?\nendstream/.exec(content)?.[1] ?? ""
    const group = inflateSync(Buffer.from(packed, "latin1")).toString("latin1")
    const first = Number(/\/First (\d+)/.exec(content)?.[1])
    const starts = [...group.slice(0, first).matchAll(/(\d+) (\d+)/g)]
    for (const [, inner, start] of starts) {
      objects.set(`${inner} 0 R`, group.slice(first + Number(start)))
    }
  }
  return objects
}

const inherited = ["/Resources", "/MediaBox", "/CropBox", "/Rotate"]

export type Tree = {
  /** What each page has, also from the groups it is in, which is how readers see it. */
  pages: Dict[]
  /** Where the tree says something that isn't so. */
  faults: string[]
}

/**
 * The pages of a PDF, read without pdf-lib, which finds pages also where the tree is wrong. Strict
 * readers then show too few, or none.
 */
export const treeOf = async (file: Blob): Promise<Tree> => {
  const text = Buffer.from(await file.arrayBuffer()).toString("latin1")
  const objects = objectsOf(text)
  const faults: string[] = []

  const read = (value: Value | undefined): Value => {
    if (typeof value !== "string" || !value.endsWith(" R")) return value ?? "null"
    const content = objects.get(value)
    if (content === undefined) throw new Error(`Nothing is at ${value}.`)
    return parse(content)
  }

  const walk = (ref: Value | undefined, parent: Value | undefined, given: Dict): Dict[] => {
    const node = read(ref)
    if (!isDict(node)) throw new Error("A part of the tree is no dictionary.")
    if (node["/Parent"] !== parent) {
      faults.push(`${String(ref)} has the parent ${String(node["/Parent"])}, not ${String(parent)}`)
    }
    const own = Object.fromEntries(
      inherited.flatMap((key) => (node[key] === undefined ? [] : [[key, read(node[key])]])),
    )
    const all = { ...given, ...own }
    if (node["/Type"] === "/Page") return [{ ...node, ...all }]
    if (node["/Type"] !== "/Pages") throw new Error("A part of the tree has the wrong type.")
    const kids = read(node["/Kids"])
    if (!Array.isArray(kids)) throw new Error("A group has no list of pages.")
    const pages = kids.flatMap((kid) => walk(kid, ref, all))
    if (node["/Count"] !== pages.length) {
      faults.push(`${String(ref)} counts ${String(node["/Count"])} pages, not ${pages.length}`)
    }
    return pages
  }

  const root = /\/Root (\d+ 0 R)(?![^]*\/Root)/.exec(text)?.[1]
  const catalog = read(root)
  if (!isDict(catalog)) throw new Error("There is no catalog.")
  return { pages: walk(catalog["/Pages"], undefined, {}), faults }
}
