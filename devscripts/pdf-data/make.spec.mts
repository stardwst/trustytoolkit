import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"

import { describe, expect, it, onTestFinished, vi } from "vitest"

import { unpack } from "../../pdf/src/reader/unpack.ts"
import { makePdfData, orders, pack, sourcesOf } from "./make.mts"

const root = fileURLToPath(new URL("../../", import.meta.url))

/** Hands out the bytes in pieces of a size, as a slow connection does. */
const streamOf = (bytes: Uint8Array, piece: number) =>
  new ReadableStream<Uint8Array<ArrayBuffer>>({
    start: (control) => {
      for (let at = 0; at < bytes.length; at += piece) {
        control.enqueue(new Uint8Array(bytes.subarray(at, at + piece)))
      }
      control.close()
    },
  })

type Found = [name: string, content: Buffer][]

const unpacked = async (
  packed: Uint8Array,
  { piece = 65_536, isZipped = true, found = [] as Found } = {},
): Promise<Found> => {
  const stream = streamOf(packed, piece)
  await unpack(
    isZipped ? stream.pipeThrough(new DecompressionStream("gzip")) : stream,
    (name, bytes) => found.push([name, Buffer.from(bytes)]),
  )
  return found
}

const noise = Buffer.from(Array.from({ length: 70_000 }, (_, index) => (index * index) >> 5))
const files: Found = [
  ["a", noise],
  ["empty", Buffer.alloc(0)],
  ["b", Buffer.concat([Buffer.from("new"), noise.subarray(100, 60_000)])],
  ["last", Buffer.from("x")],
]

/** The same numbers in every run, so that a failure can be looked at again. */
const dice = (seed: number) => (sides: number) => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0
  return (seed >>> 8) % sides
}

describe("pack", () => {
  it("gives back every file, also ones that repeat others from far back", async () => {
    expect(await unpacked(pack(files), { piece: 977 })).toEqual(files)
  })

  for (const isZipped of [true, false]) {
    it(`never gives wrong bytes for damaged input, and always ends (${isZipped ? "zipped" : "plain"})`, async () => {
      const whole = isZipped ? pack(files) : gunzipSync(pack(files))
      const roll = dice(7)
      let failures = 0
      for (let round = 0; round < 400; round += 1) {
        const isCut = round % 2 === 0
        const damaged = Buffer.from(isCut ? whole.subarray(0, roll(whole.length)) : whole)
        // Half of the damage is where the list and the first numbers are.
        const at = roll(round % 4 === 1 ? 200 : whole.length)
        if (!isCut) damaged[at] = (damaged[at]! + 1 + roll(255)) % 256
        const found: Found = []
        // oxlint-disable-next-line no-await-in-loop
        await unpacked(damaged, { piece: 1 + roll(9_000), isZipped, found }).catch(() => {
          failures += 1
        })
        expect(found, `round ${round}`).toEqual(files.slice(0, found.length))
      }
      expect(failures).toBeGreaterThan(350)
    })
  }
})

describe("unpack", () => {
  it("lets go of a damaged file, which would otherwise stay open", async () => {
    const cancel = vi.fn<() => void>()
    const stream = new ReadableStream<Uint8Array>({
      start: (control) => control.enqueue(new Uint8Array(64).fill(255)),
      cancel,
    })
    await expect(unpack(stream, () => {})).rejects.toThrow("damaged")
    expect(cancel).toHaveBeenCalledTimes(1)
  })
})

describe("makePdfData", () => {
  // It packs all of it, which takes a while on a busy computer.
  it(
    "has every file as it was, Arial's stand-ins first, in under 1.6 MB",
    { timeout: 60_000 },
    async () => {
      const folder = await mkdtemp(join(tmpdir(), "pdf-data-"))
      onTestFinished(() => rm(folder, { recursive: true }))
      await makePdfData(root, folder)
      const packed = await readFile(join(folder, "pdf-data.bin"))
      const made = new Map(await unpacked(packed))
      const paths = sourcesOf(orders["pdf-data"]!, root)
      expect(JSON.parse(await readFile(join(folder, "pdf-data.sources.json"), "utf8"))).toEqual(
        paths,
      )
      expect([...made.keys()]).toEqual(paths.map((path) => basename(path)))
      expect([...made.keys()][0]).toBe("LiberationSans-Regular.ttf")
      for (const path of paths) {
        // oxlint-disable-next-line no-await-in-loop
        expect(made.get(basename(path))?.equals(await readFile(join(root, path))), path).toBe(true)
      }
      expect(packed.length).toBeLessThan(1_600_000)
    },
  )

  it("has everything that pdf.js can ask for by itself", async () => {
    const names = new Set(sourcesOf(orders["pdf-data"]!, root).map((path) => basename(path)))
    const worker = await readFile(
      join(root, "pdf/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
      "utf8",
    )
    const [, list = ""] = /BUILT_IN_CMAPS = new Set\(\[([^\]]+)\]/.exec(worker) ?? []
    const maps = [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => `${name}.bcmap`)
    const fonts = [...worker.matchAll(/"((?:Foxit|LiberationSans)[\w-]*\.(?:pfb|ttf))"/g)].map(
      ([, name = ""]) => name,
    )
    const decoders = [...worker.matchAll(/([a-z]\w{3,}\.wasm)/g)]
      .map(([, name = ""]) => name)
      // PDF to JPG has it in its own script, and the other tools do without.
      .filter((name) => name !== "qcms_bg.wasm")
    expect(maps.length).toBeGreaterThan(100)
    expect(fonts.length).toBeGreaterThan(13)
    expect(decoders.length).toBeGreaterThan(1)
    expect([...maps, ...fonts, ...decoders].filter((name) => !names.has(name))).toEqual([])
  })
})
