import {
  PDFNumber,
  PDFObjectStream,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFHeader,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { holdsUnread } from "./lenient.ts"
import { renumber } from "./renumber.ts"

/** How many objects are compressed together. A reader has to unpack all of them to get one. */
const groupSize = 100

const encoder = new TextEncoder()

const canCompress = ([ref, object]: [PDFRef, PDFObject]): boolean =>
  ref.generationNumber === 0 && !(object instanceof PDFStream) && !holdsUnread(object)

/** Older versions, which some archives insist on, don't have compressed objects. */
const allowsCompression = (header: PDFHeader): boolean => {
  const [major = 1, minor = 0] = header.getVersionString().split(".").map(Number)
  return major > 1 || minor >= 5
}

/** Where an object is: nowhere, at a place in the file, or in a group and there at a position. */
type Entry = [type: 0 | 1 | 2, place: number, position: number]

const widths = [1, 5, 2] as const

const encodeEntries = (entries: Entry[]): Uint8Array => {
  const size = widths.reduce((sum, width) => sum + width, 0)
  const bytes = new Uint8Array(entries.length * size)
  let offset = 0
  for (const entry of entries) {
    widths.forEach((width, field) => {
      for (let index = width - 1; index >= 0; index -= 1) {
        bytes[offset] = Math.floor((entry[field] ?? 0) / 256 ** index) % 256
        offset += 1
      }
    })
  }
  return bytes
}

/** The first number and the length of each run of numbers. */
const runsOf = (numbers: number[]): number[] => {
  const runs: [number, number][] = []
  for (const number of numbers) {
    const run = runs.at(-1)
    if (run !== undefined && run[0] + run[1] === number) run[1] += 1
    else runs.push([number, 1])
  }
  return runs.flat()
}

/** Where an object is, and which one is free next, in the table of an old version. */
const row = (place: number, generation: number, use: "n" | "f"): string =>
  `${String(place).padStart(10, "0")} ${String(generation).padStart(5, "0")} ${use} \n`

/**
 * One table of every number from 0 on, as the oldest readers want it. A number that nothing has is
 * listed as free, and leads to the next free one.
 */
const tableOf = (entries: ReadonlyMap<number, Entry>, size: number): string => {
  const rows: string[] = []
  let free = 0
  for (let number = size - 1; number >= 0; number -= 1) {
    const entry = entries.get(number)
    if (entry !== undefined) rows.push(row(entry[1], entry[2], "n"))
    else {
      rows.push(row(free, number === 0 ? 65535 : 0, "f"))
      free = number
    }
  }
  return `xref\n0 ${size}\n${rows.toReversed().join("")}`
}

const bytesOf = (object: PDFObject): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(object.sizeInBytes())
  object.copyBytesInto(bytes, 0)
  return bytes
}

/** A finished file, and whether something of the pages that aren't in it may be left in it. */
export type Written = { blob: Blob; mayHoldMore: boolean }

/**
 * Writes a document. pdf-lib's own way takes minutes for one with many objects, as it looks through
 * all of them for each one, and it needs the memory for a second copy of every picture. For old
 * versions it also lists objects in parts, which strict readers refuse.
 */
export const write = async (context: PDFContext): Promise<Blob> => {
  const type = "application/pdf"
  const parts: Uint8Array<ArrayBuffer>[] = []
  const entries = new Map<number, Entry>()
  let size = 0
  const push = (part: Uint8Array<ArrayBuffer> | string): void => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part
    parts.push(bytes)
    size += bytes.length
  }
  const pushObject = (ref: PDFRef, object: PDFObject): void => {
    entries.set(ref.objectNumber, [1, size, ref.generationNumber])
    push(`${ref.objectNumber} ${ref.generationNumber} obj\n`)
    if (object instanceof PDFRawStream) {
      object.updateDict()
      push(bytesOf(object.dict))
      push("\nstream\n")
      push(object.contents as Uint8Array<ArrayBuffer>)
      push("\nendstream")
    } else {
      push(bytesOf(object))
    }
    push("\nendobj\n")
  }

  push(`%PDF-${context.header.getVersionString()}\n`)
  // A comment that shows other programs that the file isn't text.
  push(Uint8Array.of(0x25, 0x81, 0x81, 0x81, 0x81, 0x0a))
  const { objects, Root, Info, ID } = renumber(context)
  let last = objects.at(-1)?.[0].objectNumber ?? 0

  if (!allowsCompression(context.header)) {
    objects.forEach(([ref, object]) => pushObject(ref, object))
    const start = size
    push(tableOf(entries, last + 1))
    push("trailer\n")
    push(bytesOf(context.obj({ Size: last + 1, Root, Info, ID })))
    push(`\nstartxref\n${start}\n%%EOF\n`)
    return new Blob(parts, { type })
  }

  const small = objects.filter(canCompress)
  objects.filter((entry) => !canCompress(entry)).forEach(([ref, object]) => pushObject(ref, object))

  for (let start = 0; start < small.length; start += groupSize) {
    const group = small.slice(start, start + groupSize)
    last += 1
    const number = last
    group.forEach(([ref], index) => entries.set(ref.objectNumber, [2, number, index]))
    pushObject(PDFRef.of(number), PDFObjectStream.withContextAndObjects(context, group))
  }

  const start = size
  last += 1
  entries.set(last, [1, start, 0])
  // The number that nothing may have, which a table lists all the same.
  entries.set(0, [0, 0, 65535])
  const sorted = [...entries].toSorted(([a], [b]) => a - b)
  const index = context.flateStream(encodeEntries(sorted.map(([, entry]) => entry)), {
    Type: "XRef",
    Size: PDFNumber.of(last + 1),
    W: [...widths],
    Index: runsOf(sorted.map(([number]) => number)),
    Root,
    Info,
    ID,
  })
  pushObject(PDFRef.of(last), index)
  push(`startxref\n${start}\n%%EOF\n`)
  return new Blob(parts, { type })
}
