export type Bytes = Uint8Array<ArrayBuffer>

/** Bytes that are written one after another, without knowing how many there will be. */
export type Writer = {
  byte: (value: number) => void
  /** Two bytes, with the smaller one first, as GIF has all its numbers. */
  short: (value: number) => void
  all: (values: ArrayLike<number>) => void
  done: () => Bytes
}

export const writer = (start = 1024): Writer => {
  let bytes: Bytes = new Uint8Array(start)
  let length = 0
  const reserve = (count: number) => {
    if (length + count <= bytes.length) return
    const larger = new Uint8Array(Math.max(bytes.length * 2, length + count))
    larger.set(bytes.subarray(0, length))
    bytes = larger
  }
  const byte = (value: number) => {
    if (length === bytes.length) reserve(1)
    bytes[length] = value
    length += 1
  }
  return {
    byte,
    short: (value) => {
      byte(value & 255)
      byte(value >> 8)
    },
    all: (values) => {
      reserve(values.length)
      bytes.set(values, length)
      length += values.length
    },
    done: () => bytes.slice(0, length),
  }
}
