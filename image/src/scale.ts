import type { Pixels, Size, Strip } from "./pixels.ts"

/** How many source pixels to each side of a new one count, before the scale is taken into account. */
const reach = 3

const lanczos = (x: number): number => {
  if (x === 0) return 1
  if (Math.abs(x) >= reach) return 0
  const angle = Math.PI * x
  return (reach * Math.sin(angle) * Math.sin(angle / reach)) / (angle * angle)
}

/** `near` to `far` are the source pixels that lie closest, within one new pixel to each side. */
type Mix = { start: number; weights: Float32Array; near: number; far: number }

/** For every new pixel along one side, the source pixels it is mixed from and their shares. */
const mixes = (from: number, to: number): Mix[] => {
  const ratio = from / to
  const spread = Math.max(ratio, 1)
  return Array.from({ length: to }, (_, index) => {
    const center = (index + 0.5) * ratio
    const start = Math.max(0, Math.floor(center - reach * spread))
    const end = Math.min(from, Math.ceil(center + reach * spread))
    const weights = Float32Array.from({ length: end - start }, (__, offset) =>
      lanczos((start + offset + 0.5 - center) / spread),
    )
    const sum = weights.reduce((total, weight) => total + weight, 0)
    return {
      start,
      weights: weights.map((weight) => weight / sum),
      near: Math.max(0, Math.floor(center - spread + 0.5)),
      far: Math.min(from, Math.ceil(center + spread - 0.5)),
    }
  })
}

/** Colors are stored so that dark ones get more steps. Mixing needs the amount of light instead. */
const toLight = Float32Array.from({ length: 256 }, (_, value) => {
  const share = value / 255
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
})

const steps = 65_535
const fromLight = Uint8Array.from({ length: steps + 1 }, (_, step) => {
  const share = step / steps
  return Math.round(255 * (share <= 0.0031308 ? share * 12.92 : 1.055 * share ** (1 / 2.4) - 0.055))
})
/** The stored number for an amount of light from 0 to 1. */
export const colorOf = (light: number): number =>
  fromLight[Math.round(Math.min(1, Math.max(0, light)) * steps)] ?? 0

/**
 * The filter's negative weights keep edges sharp, but also reach past them: a dark line appears
 * around a light detail, and a light one around a dark detail. So a mix is held between the least
 * and the most of the pixels closest to it, which leaves the edge as steep as it was.
 */
const hold = (value: number, least: number, most: number): number =>
  value < least ? least : value > most ? most : value

/** One row in light, with each color as strong as its pixel is opaque, squeezed to the new width. */
const squeeze = (row: Float32Array, columns: Mix[], line: Float32Array): void => {
  for (let x = 0; x < columns.length; x += 1) {
    const { start, weights, near, far } = columns[x]!
    let red = 0
    let green = 0
    let blue = 0
    let alpha = 0
    for (let index = 0, at = start * 4; index < weights.length; index += 1, at += 4) {
      const weight = weights[index]!
      red += row[at]! * weight
      green += row[at + 1]! * weight
      blue += row[at + 2]! * weight
      alpha += row[at + 3]! * weight
    }
    let at = near * 4
    let [lowRed, highRed] = [row[at]!, row[at]!]
    let [lowGreen, highGreen] = [row[at + 1]!, row[at + 1]!]
    let [lowBlue, highBlue] = [row[at + 2]!, row[at + 2]!]
    let [lowAlpha, highAlpha] = [row[at + 3]!, row[at + 3]!]
    for (at += 4; at < far * 4; at += 4) {
      const r = row[at]!
      const g = row[at + 1]!
      const b = row[at + 2]!
      const a = row[at + 3]!
      if (r < lowRed) lowRed = r
      else if (r > highRed) highRed = r
      if (g < lowGreen) lowGreen = g
      else if (g > highGreen) highGreen = g
      if (b < lowBlue) lowBlue = b
      else if (b > highBlue) highBlue = b
      if (a < lowAlpha) lowAlpha = a
      else if (a > highAlpha) highAlpha = a
    }
    line[x * 4] = hold(red, lowRed, highRed)
    line[x * 4 + 1] = hold(green, lowGreen, highGreen)
    line[x * 4 + 2] = hold(blue, lowBlue, highBlue)
    line[x * 4 + 3] = hold(alpha, lowAlpha, highAlpha)
  }
}

/**
 * Makes a picture smaller or larger with a Lanczos filter, which keeps edges smooth and details
 * sharp, the same way in every browser. Its halos are cut off. It takes the source in strips from top to bottom, so that a
 * large photo never has to be in memory twice.
 */
export const scale = (source: Size, strips: Iterable<Strip>, { width, height }: Size): Pixels => {
  const columns = mixes(source.width, width)
  const rows = mixes(source.height, height)
  const kept = Math.max(...rows.map(({ weights }) => weights.length))
  // The latest squeezed rows. A new one replaces the oldest, which no row still to come needs.
  const lines = Array.from({ length: kept }, () => new Float32Array(width * 4))
  const row = new Float32Array(source.width * 4)
  const sum = new Float32Array(width * 4)
  const least = new Float32Array(width * 4)
  const most = new Float32Array(width * 4)
  const data = new Uint8ClampedArray(width * height * 4)
  let next = 0

  const write = ({ start, weights, near, far }: Mix, y: number) => {
    sum.fill(0)
    weights.forEach((weight, index) => {
      const line = lines[(start + index) % kept]!
      for (let at = 0; at < sum.length; at += 1) sum[at]! += line[at]! * weight
    })
    const first = lines[near % kept]!
    least.set(first)
    most.set(first)
    for (let index = near + 1; index < far; index += 1) {
      const line = lines[index % kept]!
      for (let at = 0; at < sum.length; at += 1) {
        const value = line[at]!
        if (value < least[at]!) least[at] = value
        else if (value > most[at]!) most[at] = value
      }
    }
    for (let at = 0; at < sum.length; at += 1) sum[at] = hold(sum[at]!, least[at]!, most[at]!)
    for (let from = 0, at = y * width * 4; from < sum.length; from += 4, at += 4) {
      const alpha = sum[from + 3]!
      if (alpha <= 0) continue
      data[at] = colorOf(sum[from]! / alpha)
      data[at + 1] = colorOf(sum[from + 1]! / alpha)
      data[at + 2] = colorOf(sum[from + 2]! / alpha)
      data[at + 3] = Math.round(alpha * 255)
    }
  }

  for (const strip of strips) {
    for (let y = 0; y < strip.height; y += 1) {
      const offset = y * source.width * 4
      for (let at = 0; at < row.length; at += 4) {
        const alpha = strip.data[offset + at + 3]! / 255
        row[at] = toLight[strip.data[offset + at]!]! * alpha
        row[at + 1] = toLight[strip.data[offset + at + 1]!]! * alpha
        row[at + 2] = toLight[strip.data[offset + at + 2]!]! * alpha
        row[at + 3] = alpha
      }
      const current = strip.top + y
      squeeze(row, columns, lines[current % kept]!)
      while (next < height && rows[next]!.start + rows[next]!.weights.length - 1 <= current) {
        write(rows[next]!, next)
        next += 1
      }
    }
  }
  return { width, height, data }
}
