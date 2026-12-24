import type { Blocks } from "./capacity.ts"

/** Multiplies in the field of 256 numbers that the standard uses, x⁸ + x⁴ + x³ + x² + 1. */
const multiply = (a: number, b: number): number => {
  let product = 0
  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d)
    product ^= ((b >>> bit) & 1) * a
  }
  return product
}

/** The polynomial (x - 1)(x - 2)(x - 4)… of a degree, without its first coefficient, which is 1. */
const divisorOf = (degree: number): number[] => {
  let divisor = [1]
  let root = 1
  for (let step = 0; step < degree; step += 1) {
    const times = divisor.map((value) => multiply(value, root))
    divisor = [...divisor, 0].map((value, index) => value ^ (times[index - 1] ?? 0))
    root = multiply(root, 2)
  }
  return divisor.slice(1)
}

/** The Reed–Solomon bytes from which a scanner restores damaged ones. */
const correctionOf = (data: Uint8Array, divisor: readonly number[]): number[] => {
  let rest = divisor.map(() => 0)
  for (const byte of data) {
    const factor = byte ^ (rest[0] ?? 0)
    rest = divisor.map((value, index) => (rest[index + 1] ?? 0) ^ multiply(value, factor))
  }
  return rest
}

/** Adds correction to the data and mixes the blocks, so that one stain damages a little of each. */
export const protect = (data: Uint8Array, { count, correction, total }: Blocks): Uint8Array => {
  const divisor = divisorOf(correction)
  // The last blocks can be a byte longer than the first ones.
  const short = Math.floor(total / count) - correction
  const longer = total % count
  let start = 0
  const blocks = Array.from({ length: count }, (_, index) => {
    const end = start + short + (index >= count - longer ? 1 : 0)
    const bytes = data.subarray(start, end)
    start = end
    return { bytes, extra: correctionOf(bytes, divisor) }
  })

  const mixed: number[] = []
  const take = (byte: number | undefined) => byte !== undefined && mixed.push(byte)
  for (let index = 0; index <= short; index += 1) blocks.forEach(({ bytes }) => take(bytes[index]))
  for (let index = 0; index < correction; index += 1) {
    blocks.forEach(({ extra }) => take(extra[index]))
  }
  return Uint8Array.from(mixed)
}
