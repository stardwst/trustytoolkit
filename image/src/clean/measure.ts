/** How many more bits say how long a repeated piece is, and how far back it is, by its code. */
const lengthBits = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
]
const firstLengths = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
  163, 195, 227, 258,
]
const farBits = (code: number): number => Math.max(0, (code >> 1) - 1)

/** The order in which the lengths of the codes for the lengths of all other codes come. */
const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

const longest = 15

/** For each run of 15 bits, the number whose code it starts with, times 16, and that code's length. */
const tableOf = (lengths: readonly number[]): Uint16Array => {
  const table = new Uint16Array(1 << longest)
  let code = 0
  for (let length = 1; length <= longest; length += 1) {
    for (const [value, own] of lengths.entries()) {
      if (own !== length) continue
      let start = 0
      for (let bit = 0; bit < length; bit += 1) start |= ((code >> bit) & 1) << (length - 1 - bit)
      for (let at = start; at < table.length; at += 1 << length) table[at] = value * 16 + length
      code += 1
    }
    code <<= 1
  }
  return table
}

const usual = {
  letters: () =>
    tableOf(
      Array.from({ length: 288 }, (_, at) => (at < 144 ? 8 : at < 256 ? 9 : at < 280 ? 7 : 8)),
    ),
  far: () => tableOf(Array.from({ length: 30 }, () => 5)),
}

/**
 * Where packed data (RFC 1951) ends, and how many bytes come out of it. The browser can unpack it, but
 * doesn't say where it ended if something else follows. `undefined` if it is damaged or cut short, or
 * if more than `most` bytes come out, as a small file can hold more than anybody wants to wait for.
 */
export const measure = (
  bytes: Uint8Array,
  most: number,
): { size: number; end: number } | undefined => {
  let at = 0
  let [held, bits] = [0, 0]
  let size = 0
  const fill = (count: number) => {
    while (bits < count) {
      held |= (bytes[at] ?? 0) << bits
      at += 1
      bits += 8
    }
  }
  const drop = (count: number) => {
    held >>>= count
    bits -= count
  }
  const take = (count: number): number => {
    fill(count)
    const value = held & ((1 << count) - 1)
    drop(count)
    return value
  }
  /** The number that the next code stands for, or -1 if there is no such code. */
  const read = (table: Uint16Array): number => {
    fill(longest)
    const found = table[held & (table.length - 1)] ?? 0
    drop(found & 15)
    return found === 0 ? -1 : found >> 4
  }
  const readTables = () => {
    const [letters, far, own] = [take(5) + 257, take(5) + 1, take(4) + 4]
    const short = Array.from({ length: 19 }, () => 0)
    for (const place of order.slice(0, own)) short[place] = take(3)
    const table = tableOf(short)
    const lengths: number[] = []
    while (lengths.length < letters + far) {
      const value = read(table)
      if (value === -1) return undefined
      if (value < 16) lengths.push(value)
      else {
        const again = value === 16 ? (lengths.at(-1) ?? 0) : 0
        const count = value === 16 ? take(2) + 3 : value === 17 ? take(3) + 3 : take(7) + 11
        for (let index = 0; index < count; index += 1) lengths.push(again)
      }
    }
    return { letters: tableOf(lengths.slice(0, letters)), far: tableOf(lengths.slice(letters)) }
  }

  for (let isLast = false; !isLast;) {
    isLast = take(1) === 1
    const kind = take(2)
    if (kind === 0) {
      // Bytes that aren't packed start at the next whole one, with their number.
      drop(bits % 8)
      const count = take(16)
      if ((count ^ take(16)) !== 0xffff) return undefined
      at += count - bits / 8
      held = 0
      bits = 0
      size += count
    } else {
      const tables =
        kind === 1 ? { letters: usual.letters(), far: usual.far() } : kind === 2 && readTables()
      if (!tables) return undefined
      for (;;) {
        const value = read(tables.letters)
        if (value === 256) break
        if (value < 0 || value > 285 || at > bytes.length + 4 || size > most) return undefined
        if (value < 256) size += 1
        else {
          size += (firstLengths[value - 257] ?? 0) + take(lengthBits[value - 257] ?? 0)
          const code = read(tables.far)
          if (code < 0 || code > 29) return undefined
          take(farBits(code))
        }
      }
    }
    if (at - Math.floor(bits / 8) > bytes.length) return undefined
  }
  return { size, end: at - Math.floor(bits / 8) }
}
