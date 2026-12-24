/**
 * The files that pdf.js may need come as one, made by `pnpm fonts`. Unzipped, it is the size and the
 * checksum of a list in JSON, the list itself, and then steps. A step has three numbers: how many new
 * bytes follow, how far back to go after them, and how many bytes to repeat from there. ZIP itself only
 * looks back 32 KB, and Adobe's character maps repeat each other over longer distances.
 */
export type Entry = [name: string, size: number, checksum: number]

/** Each number is written in four bytes. */
export const numberSize = 4

/** ZIP's own checksum comes last, and files are handed out before that. This one is FNV-1a. */
export const checksumOf = (bytes: Uint8Array): number => {
  let sum = 0x811c9dc5
  for (const byte of bytes) sum = Math.imul(sum ^ byte, 0x01000193)
  return sum >>> 0
}

/** Far more than there is. A damaged file could otherwise ask for all of a device's memory. */
const most = { list: 2 ** 16, files: 2 ** 24 }

const insist = (isRight: boolean): void => {
  if (!isRight) throw new Error("The file is damaged.")
}

/** Gives out a stream's bytes in the amounts that are asked for. */
class Bytes {
  readonly #reader: ReadableStreamDefaultReader<Uint8Array>
  #chunk = new Uint8Array()

  constructor(stream: ReadableStream<Uint8Array>) {
    this.#reader = stream.getReader()
  }

  /** Some of the next bytes, at least one and at most `limit`. */
  async some(limit: number): Promise<Uint8Array> {
    while (this.#chunk.length === 0) {
      // Each piece follows the one before.
      // oxlint-disable-next-line no-await-in-loop
      const { done, value } = await this.#reader.read()
      if (done) throw new Error("The file ends too early.")
      this.#chunk = new Uint8Array(value)
    }
    const part = this.#chunk.subarray(0, limit)
    this.#chunk = this.#chunk.subarray(part.length)
    return part
  }

  async exactly(size: number): Promise<Uint8Array> {
    const bytes = new Uint8Array(size)
    for (let at = 0; at < size;) {
      // oxlint-disable-next-line no-await-in-loop
      const part = await this.some(size - at)
      bytes.set(part, at)
      at += part.length
    }
    return bytes
  }

  async numbers(count: number): Promise<number[]> {
    const view = new DataView((await this.exactly(count * numberSize)).buffer)
    return Array.from({ length: count }, (_, index) => view.getUint32(index * numberSize, true))
  }

  /** Lets the stream go, as nobody needs the rest of a damaged file. */
  async cancel(): Promise<void> {
    await this.#reader.cancel().catch(() => {})
  }

  /** Reads what is left, so that the browser can keep the file. */
  async rest(): Promise<void> {
    // oxlint-disable-next-line no-await-in-loop
    while (!(await this.#reader.read()).done);
  }
}

const unpackFrom = async (
  bytes: Bytes,
  found: (name: string, bytes: Uint8Array) => void,
): Promise<void> => {
  const [length = 0, checksum] = await bytes.numbers(2)
  insist(length <= most.list)
  const list = await bytes.exactly(length)
  insist(checksumOf(list) === checksum)
  const entries: Entry[] = JSON.parse(new TextDecoder().decode(list))
  const total = entries.reduce((sum, [, size]) => sum + size, 0)
  insist(total <= most.files)
  const all = new Uint8Array(total)
  let filled = 0
  let next = 0
  let start = 0

  const tell = () => {
    for (let entry = entries[next]; entry && start + entry[1] <= filled; entry = entries[next]) {
      const [name, size, sum] = entry
      const file = all.subarray(start, start + size)
      insist(checksumOf(file) === sum)
      found(name, file)
      start += size
      next += 1
    }
  }

  while (filled < total) {
    // oxlint-disable-next-line no-await-in-loop
    const [fresh = 0, back = 0, repeated = 0] = await bytes.numbers(3)
    insist(filled + fresh + repeated <= total && back <= filled + fresh && repeated <= back)
    for (const end = filled + fresh; filled < end; tell()) {
      // oxlint-disable-next-line no-await-in-loop
      const part = await bytes.some(end - filled)
      all.set(part, filled)
      filled += part.length
    }
    all.copyWithin(filled, filled - back, filled - back + repeated)
    filled += repeated
    tell()
  }
  await bytes.rest()
}

/**
 * Unpacks the files, and tells of each as soon as all of it is there. It reads on at full speed
 * whatever becomes of them: the server could notice a pause.
 */
export const unpack = async (
  stream: ReadableStream<Uint8Array>,
  found: (name: string, bytes: Uint8Array) => void,
): Promise<void> => {
  const bytes = new Bytes(stream)
  try {
    await unpackFrom(bytes, found)
  } catch (error) {
    await bytes.cancel()
    throw error
  }
}
