import { pngChunks, type Chunk } from "@trustytoolkit/image/inspect"

import { deflate, four, inflate, isSame, join, latin, text } from "../bytes.ts"
import { crc32 } from "../crc.ts"
import { onlyTurned } from "../exif.ts"
import { plain, type Plain } from "../profile.ts"
import { Refusal, type Piece, type Split } from "../split.ts"

/**
 * The parts that decide what a PNG looks like, and how long those are whose length is fixed. A longer
 * one has something else behind its content.
 */
const visible: Record<string, number | undefined> = {
  IHDR: 13,
  PLTE: undefined,
  tRNS: undefined,
  IDAT: undefined,
  IEND: 0,
  sRGB: 1,
  gAMA: 4,
  cHRM: 32,
  cICP: 4,
  mDCV: 24,
  cLLI: 8,
  sBIT: undefined,
  // How many pixels go into an inch, by which some programs choose the size on the screen.
  pHYs: 9,
  // The three that make up an animation.
  acTL: 8,
  fcTL: 26,
  fdAT: undefined,
}

const isVisible = ({ name, data }: Chunk): boolean => {
  if (!Object.hasOwn(visible, name)) return false
  const length = visible[name]
  return length === undefined || data.length === length
}

const pngChunk = (name: string, data: Uint8Array): Uint8Array => {
  const content = join(latin(name), data)
  return join(four(data.length), content, four(crc32(content)))
}

const unpack = (data: Uint8Array): Promise<Uint8Array> =>
  // A note that can't be unpacked is taken out like any other. There is just less to say about it.
  inflate(data).catch(() => new Uint8Array())

const utf8 = new TextDecoder()

/** ImageMagick writes EXIF and the like as letters: a name, a length and pairs of hex digits. */
const raw = /^Raw profile type (\w+)$/

const fromHex = (value: string): Uint8Array => {
  const digits = value.replace(/^\s*\w+\s+\d+\s+/, "").replaceAll(/[^\da-f]/gi, "")
  return Uint8Array.from({ length: digits.length >> 1 }, (_, index) =>
    Number.parseInt(digits.slice(index * 2, index * 2 + 2), 16),
  )
}

const rawKinds: Record<string, "exif" | "xmp" | "photoshop"> = {
  exif: "exif",
  APP1: "exif",
  xmp: "xmp",
  iptc: "photoshop",
  "8bim": "photoshop",
}

const noteOf = (name: string, value: Uint8Array): Piece => {
  if (name === "XML:com.adobe.xmp") return { kind: "xmp", data: value }
  const kind = rawKinds[raw.exec(name)?.[1] ?? ""]
  if (kind !== undefined) return { kind, data: fromHex(text(value)) }
  return { kind: "note", name, value: utf8.decode(value) }
}

const describe = async ({ name, data }: Chunk): Promise<Piece> => {
  const end = data.indexOf(0)
  const key = text(data.subarray(0, Math.max(0, end)))
  switch (name) {
    case "eXIf":
      return { kind: "exif", data }
    case "tEXt":
      return noteOf(key, data.subarray(end + 1))
    case "zTXt":
      return noteOf(key, await unpack(data.subarray(end + 2)))
    case "iTXt": {
      const language = data.indexOf(0, end + 3)
      const start = data.indexOf(0, language + 1) + 1
      const value = data.subarray(start)
      return noteOf(key, data[end + 1] === 1 ? await unpack(value) : value)
    }
    case "tIME":
      return { kind: "date" }
    case "caBX":
      return { kind: "credentials" }
    default:
      return { kind: "other" }
  }
}

const profileChunk = async ({
  data,
}: Chunk): Promise<(Plain & { chunk: Uint8Array }) | undefined> => {
  const name = data.indexOf(0)
  const profile = plain(await unpack(data.subarray(name + 2)))
  if (profile === undefined) return undefined
  const packed = await deflate(profile.profile)
  return { ...profile, chunk: pngChunk("iCCP", join(latin("ICC\0\0"), packed)) }
}

export const splitPng = async (bytes: Uint8Array): Promise<Split> => {
  const chunks = [...pngChunks(bytes)]
  const names = new Set(chunks.map(({ name }) => name))
  if (chunks[0]?.name !== "IHDR" || !names.has("IDAT")) throw new Refusal("damaged")

  const parts: Uint8Array[] = [bytes.subarray(0, 8)]
  const removed: Piece[] = []
  const kept = { turned: false, colors: false }
  for (const chunk of chunks) {
    const { name, data, start, end } = chunk
    if (isVisible(chunk)) parts.push(bytes.subarray(start, end))
    else if (name === "iCCP" && !kept.colors) {
      // oxlint-disable-next-line no-await-in-loop
      const profile = await profileChunk(chunk)
      if (profile) parts.push(profile.chunk)
      else removed.push({ kind: "other" })
      if (profile?.device !== undefined) removed.push({ kind: "profile", name: profile.device })
      kept.colors = profile !== undefined
    } else {
      // It stays where it was, as browsers pass over one that comes after the pixels.
      const turned = name === "eXIf" && !kept.turned ? onlyTurned(data) : undefined
      if (turned) parts.push(pngChunk("eXIf", turned))
      kept.turned ||= turned !== undefined
      // oxlint-disable-next-line no-await-in-loop
      if (!turned || !isSame(turned, data)) removed.push(await describe(chunk))
    }
  }
  // Programs that write over a longer file can leave the end of what was there before.
  if ((chunks.at(-1)?.end ?? 0) < bytes.length) removed.push({ kind: "leftover" })
  return { parts, removed, kept }
}
