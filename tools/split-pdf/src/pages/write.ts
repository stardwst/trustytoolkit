import {
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  PDFObjectStream,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFWriter,
  type PDFContext,
  type PDFHeader,
  type PDFObject,
} from "@cantoo/pdf-lib"

const name = PDFName.of

/** How many objects are compressed together. A reader has to unpack all of them to get one. */
const groupSize = 100

const encoder = new TextEncoder()

const isType = (object: PDFObject, type: string): boolean =>
  object instanceof PDFStream && object.dict.lookup(name("Type")) === name(type)

/** What a file had to find its objects. The new one gets its own. */
const isIndex = (object: PDFObject): boolean => isType(object, "XRef") || isType(object, "ObjStm")

const canCompress = ([ref, object]: [PDFRef, PDFObject]): boolean =>
  ref.generationNumber === 0 &&
  !(object instanceof PDFStream) &&
  !(object instanceof PDFInvalidObject)

/** Older versions, which some archives insist on, don't have compressed objects. */
const allowsCompression = (header: PDFHeader): boolean => {
  const [major = 1, minor = 0] = header.getVersionString().split(".").map(Number)
  return major > 1 || minor >= 5
}

/** Where an object is: at a place in the file, or in a group and there at a position. */
type Entry = [type: 1 | 2, place: number, position: number]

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

const bytesOf = (object: PDFObject): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(object.sizeInBytes())
  object.copyBytesInto(bytes, 0)
  return bytes
}

/**
 * A number that was freed and used again has a higher generation then. pdf-lib keeps what had the
 * number before as well, but a file can list only one of them.
 */
const dropReplaced = (context: PDFContext): void => {
  const latest = new Map<number, number>()
  const objects = context.enumerateIndirectObjects()
  objects.forEach(([{ objectNumber, generationNumber }]) => {
    latest.set(objectNumber, Math.max(latest.get(objectNumber) ?? 0, generationNumber))
  })
  objects.forEach(([ref]) => {
    if (ref.generationNumber !== latest.get(ref.objectNumber)) context.delete(ref)
  })
}

/**
 * Writes a document. pdf-lib's own way takes minutes for one with many objects, as it looks through
 * all of them for each one, and it needs the memory for a second copy of every picture.
 */
export const write = async (context: PDFContext): Promise<Blob> => {
  const type = "application/pdf"
  dropReplaced(context)
  if (!allowsCompression(context.header)) {
    const bytes = await PDFWriter.forContext(context, Number.POSITIVE_INFINITY).serializeToBuffer()
    return new Blob([new Uint8Array(bytes)], { type })
  }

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
  const objects = context.enumerateIndirectObjects().filter(([, object]) => !isIndex(object))
  const small = objects.filter(canCompress)
  objects.filter((entry) => !canCompress(entry)).forEach(([ref, object]) => pushObject(ref, object))

  let last = context.largestObjectNumber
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
  const sorted = [...entries].toSorted(([a], [b]) => a - b)
  const { Root, Info, ID } = context.trailerInfo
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
