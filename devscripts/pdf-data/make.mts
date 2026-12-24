import { globSync } from "node:fs"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { basename, join } from "node:path"
import { gzipSync } from "node:zlib"

import { checksumOf, numberSize, type Entry } from "../../pdf/src/reader/unpack.ts"

const pdfjs = "pdf/node_modules/pdfjs-dist"
const liberation = "utils/fonts/liberation-sans"

/** The kinds of files that pdf.js may need, by their paths in the repository. */
const kinds = {
  /** For Arial and Helvetica, which PDFs lack most often. */
  upright: ["Regular", "Bold"].map((style) => `${liberation}/LiberationSans-${style}.ttf`),
  italic: ["Italic", "BoldItalic"].map((style) => `${liberation}/LiberationSans-${style}.ttf`),
  /** Color profiles need one too, but only PDF to JPG has them, and brings it along. */
  decoders: ["jbig2", "openjpeg"].map((name) => `${pdfjs}/wasm/${name}.wasm`),
  /** For Times, Courier, Symbol and Dingbats. */
  foxit: [`${pdfjs}/standard_fonts/*.pfb`],
  /** For Chinese, Japanese and Korean text. */
  maps: [`${pdfjs}/cmaps/*.bcmap`],
}

/**
 * The files to make, and the order that their content arrives in. A page can use each as soon as it is
 * there, so what PDFs need most comes first, and the maps, which are the largest, last.
 */
export const orders: Record<string, (keyof typeof kinds)[]> = {
  "pdf-data": ["upright", "foxit", "decoders", "italic", "maps"],
}

export const sourcesOf = (order: (keyof typeof kinds)[], root: string): string[] =>
  order.flatMap((kind) =>
    kinds[kind].flatMap((path) =>
      path.includes("*") ? globSync(path, { cwd: root }).toSorted() : path,
    ),
  )

/** Shorter repeats aren't worth a step of their own. */
const shortest = 24
/** ZIP finds what is nearer than this by itself. */
const nearest = 32_000

const numbers = (...values: number[]): Buffer => {
  const buffer = Buffer.alloc(values.length * numberSize)
  values.forEach((value, index) => buffer.writeUInt32LE(value, index * numberSize))
  return buffer
}

/** Takes out what was there before, further back than ZIP looks. */
const withoutRepeats = (data: Buffer): Buffer => {
  const seen = new Map<string, number>()
  const steps: Buffer[] = []
  let from = 0
  let at = 0
  while (at + shortest <= data.length) {
    const key = data.toString("latin1", at, at + shortest)
    const before = seen.get(key)
    if (before === undefined) seen.set(key, at)
    if (before === undefined || at - before < nearest) {
      at += 1
      continue
    }
    let size = shortest
    while (at + size < data.length && before + size < at && data[before + size] === data[at + size])
      size += 1
    steps.push(numbers(at - from, at - before, size), data.subarray(from, at))
    at += size
    from = at
  }
  return Buffer.concat([...steps, numbers(data.length - from, 0, 0), data.subarray(from)])
}

export const pack = (files: [name: string, content: Buffer][]): Buffer => {
  const list = Buffer.from(
    JSON.stringify(
      files.map(([name, content]): Entry => [name, content.length, checksumOf(content)]),
    ),
  )
  const steps = withoutRepeats(Buffer.concat(files.map(([, content]) => content)))
  return gzipSync(Buffer.concat([numbers(list.length, checksumOf(list)), list, steps]), {
    level: 9,
  })
}

/** Makes the files, each with a list of what is in it for the page about licenses. */
export const makePdfData = async (root: string, folder: string): Promise<string[]> => {
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  return Promise.all(
    Object.entries(orders).map(async ([name, order]) => {
      const paths = sourcesOf(order, root)
      const files = await Promise.all(
        paths.map(async (path): Promise<[string, Buffer]> => [
          basename(path),
          await readFile(join(root, path)),
        ]),
      )
      await writeFile(join(folder, `${name}.bin`), pack(files))
      await writeFile(join(folder, `${name}.sources.json`), JSON.stringify(paths))
      return `${name}.bin`
    }),
  )
}
