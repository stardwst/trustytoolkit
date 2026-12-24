import type { Size } from "@trustytoolkit/image/pixels"

export const joined = (parts: Uint8Array[]): Uint8Array => {
  const file = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0))
  let at = 0
  for (const part of parts) {
    file.set(part, at)
    at += part.length
  }
  return file
}

/** A GIF as somebody sees it. Written from the standard alone, and shares no code with what writes GIFs. */
export type Seen = Size & {
  /** How often it starts over after the first time, or `undefined` if the file doesn't say. */
  repeats: number | undefined
  frames: {
    time: number
    /** What the file has for this picture. */
    stored: { left: number; top: number; width: number; height: number; own: boolean }
    /** Red, green, blue and 255, or four times 0 where nothing is. */
    pixels: Uint8Array
  }[]
  /** All extension blocks, by their label. */
  extensions: number[]
}

const unpack = (codes: number[], bits: number, count: number): number[] => {
  const clear = 1 << bits
  let table: number[][] = []
  let width = 0
  const reset = () => {
    table = Array.from({ length: clear + 2 }, (_, index) => (index < clear ? [index] : []))
    width = bits + 1
  }
  reset()
  const indices: number[] = []
  let last: number[] | undefined
  let position = 0
  const read = () => {
    let code = 0
    for (let bit = 0; bit < width; bit += 1, position += 1) {
      const byte = codes[position >> 3]
      if (byte === undefined) throw new Error("The codes end too early.")
      code |= ((byte >> (position & 7)) & 1) << bit
    }
    return code
  }
  if (read() !== clear) throw new Error("The codes don't start with a clear code.")
  for (;;) {
    const code = read()
    if (code === clear) {
      reset()
      last = undefined
      continue
    }
    if (code === clear + 1) break
    const known = table[code]
    if (known === undefined && (last === undefined || code !== table.length)) {
      throw new Error(`Code ${code} means nothing yet.`)
    }
    const entry = known ?? [...last!, last![0]!]
    for (const index of entry) indices.push(index)
    if (last !== undefined && table.length < 4096) {
      table.push([...last, entry[0]!])
      if (table.length === 1 << width && width < 12) width += 1
    }
    last = entry
  }
  if (position + 7 < codes.length * 8 - 7) throw new Error("There is more after the last code.")
  if (indices.length !== count) throw new Error(`${indices.length} pixels instead of ${count}.`)
  return indices
}

export const decode = (file: Uint8Array): Seen => {
  let at = 0
  const byte = () => {
    const value = file[at]
    if (value === undefined) throw new Error("The file ends too early.")
    at += 1
    return value
  }
  const short = () => byte() + byte() * 256
  const text = (length: number) => String.fromCharCode(...Array.from({ length }, byte))
  const table = (flags: number) =>
    Array.from({ length: 2 << (flags & 7) }, () => [byte(), byte(), byte()])
  const blocks = () => {
    const all: number[] = []
    for (let length = byte(); length > 0; length = byte()) {
      for (let index = 0; index < length; index += 1) all.push(byte())
    }
    return all
  }

  if (text(6) !== "GIF89a") throw new Error("This isn't a GIF.")
  const [width, height] = [short(), short()]
  const flags = byte()
  byte()
  byte()
  const shared = flags & 0x80 ? table(flags) : undefined
  const seen: Seen = { width, height, repeats: undefined, frames: [], extensions: [] }
  let screen = new Uint8Array(width * height * 4)
  let control = { cleared: false, clear: -1, time: 0 }

  for (let kind = byte(); kind !== 0x3b; kind = byte()) {
    if (kind === 0x21) {
      const label = byte()
      seen.extensions.push(label)
      const data = blocks()
      if (label === 0xf9) {
        control = {
          cleared: ((data[0]! >> 2) & 7) === 2,
          clear: data[0]! & 1 ? data[3]! : -1,
          time: data[1]! + data[2]! * 256,
        }
      }
      if (label === 0xff) {
        const name = String.fromCharCode(...data.slice(0, 11))
        if (name !== "NETSCAPE2.0" || data[11] !== 1) throw new Error(`An unknown ${name}.`)
        seen.repeats = data[12]! + data[13]! * 256
      }
      continue
    }
    if (kind !== 0x2c) throw new Error(`There is no block of the kind ${kind}.`)
    const area = { left: short(), top: short(), width: short(), height: short() }
    if (area.left + area.width > width || area.top + area.height > height) {
      throw new Error("A picture is outside of the GIF.")
    }
    const local = byte()
    const colors = local & 0x80 ? table(local) : shared
    if (colors === undefined) throw new Error("A picture has no colors.")
    const bits = byte()
    const pixels = Uint8Array.from(screen)
    unpack(blocks(), bits, area.width * area.height).forEach((index, place) => {
      if (index === control.clear) return
      const color = colors[index]
      if (color === undefined) throw new Error(`There is no color ${index}.`)
      const row = area.top + Math.floor(place / area.width)
      const column = area.left + (place % area.width)
      pixels.set([...color, 255], (row * width + column) * 4)
    })
    const { time, cleared } = control
    seen.frames.push({ time, stored: { ...area, own: (local & 0x80) !== 0 }, pixels })
    screen = Uint8Array.from(pixels)
    if (cleared) {
      for (let row = area.top; row < area.top + area.height; row += 1) {
        const start = (row * width + area.left) * 4
        screen.fill(0, start, start + area.width * 4)
      }
    }
  }
  if (at !== file.length) throw new Error("There is something after the end.")
  return seen
}
