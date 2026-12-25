import type { Tone } from "./pngColors.ts"

type Bytes = Uint8Array<ArrayBuffer>

const latin = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4))

/** How screens store an amount of light. */
export const stored = (light: number): number =>
  light <= 0.003_130_8 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055

const shown = (value: number): number =>
  value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4

const curves = ["rTRC", "gTRC", "bTRC"]

/** Where the parts of a profile are, or `undefined` if it doesn't say so properly. */
const partsOf = (profile: Bytes) => {
  const view = new DataView(profile.buffer, profile.byteOffset, profile.byteLength)
  const count = profile.length < 132 ? 0 : view.getUint32(128)
  if (count > 100 || 132 + count * 12 > profile.length) return undefined
  const parts = Array.from({ length: count }, (_, index) => {
    const entry = 132 + index * 12
    const [start, size] = [view.getUint32(entry + 4), view.getUint32(entry + 8)]
    return { name: latin(profile, entry), entry, start, size }
  })
  return parts.every(({ start, size }) => start + size <= profile.length) ? parts : undefined
}

/** From stored numbers to light, for the usual ways to write a curve down. */
const lightOf = (curve: Bytes): Tone | undefined => {
  const view = new DataView(curve.buffer, curve.byteOffset, curve.byteLength)
  const kind = latin(curve, 0)
  if (kind === "para") {
    const type = view.getUint16(8)
    if (curve.length < (type === 3 ? 32 : 16)) return undefined
    const [exponent = 1, a = 1, b = 0, c = 0, d = 0] = Array.from(
      { length: type === 3 ? 5 : 1 },
      (_, at) => view.getInt32(12 + at * 4) / 65_536,
    )
    if (type === 0) return (value) => value ** exponent
    if (type === 3) return (value) => (value >= d ? (a * value + b) ** exponent : c * value)
    return undefined
  }
  if (kind !== "curv" || curve.length < 12) return undefined
  const count = view.getUint32(8)
  if (count === 0) return (value) => value
  if (curve.length < 12 + count * 2) return undefined
  if (count === 1) {
    const exponent = view.getUint16(12) / 256
    return (value) => value ** exponent
  }
  return (value) => {
    const place = value * (count - 1)
    const before = Math.min(Math.floor(place), count - 2)
    const [low, high] = [view.getUint16(12 + before * 2), view.getUint16(14 + before * 2)]
    return (low + (high - low) * (place - before)) / 65_535
  }
}

/** The parts of a profile with the curves of red, green and blue, in this order. */
const curvesOf = (profile: Bytes) => {
  const parts = partsOf(profile)
  // A profile that has tables as well means those.
  if (!parts || parts.some(({ name }) => /^A2B|^cicp/.test(name))) return undefined
  const own = curves.flatMap((curve) => parts.find(({ name }) => name === curve) ?? [])
  if (own.length !== curves.length) return undefined
  return { own, data: own.map(({ start, size }) => profile.slice(start, start + size)) }
}

/** How red, green and blue each get from stored numbers to light. */
export const lightsIn = (profile: Bytes): Tone[] | undefined => {
  const lights = curvesOf(profile)?.data.flatMap((curve) => lightOf(curve) ?? [])
  return lights?.length === curves.length ? lights : undefined
}

/** The one curve that all three colors of a profile have, and the parts that say so. */
export const curveIn = (profile: Bytes) => {
  const { own, data } = curvesOf(profile) ?? {}
  if (own === undefined || data === undefined) return undefined
  const [first = new Uint8Array(), ...others] = data
  const areSame = others.every((curve) => curve.every((byte, at) => byte === first[at]))
  const light = areSame ? lightOf(first) : undefined
  return light && { own, light }
}

/** Where the three colors of ordinary screens are, as every profile for them has it. */
const usual = {
  rXYZ: [0.436, 0.2225, 0.0139],
  gXYZ: [0.3851, 0.7169, 0.0971],
  bXYZ: [0.1431, 0.0606, 0.7139],
}

const isNear = (value: number, other: number): boolean => Math.abs(value - other) < 0.002

/** Where a profile puts one of its colors, as X, Y and Z. */
export const positionIn = (profile: Bytes, name: string): number[] | undefined => {
  const part = partsOf(profile)?.find((other) => other.name === name)
  if (part === undefined || part.size < 20) return undefined
  const view = new DataView(profile.buffer, profile.byteOffset + part.start, 20)
  return [8, 12, 16].map((at) => view.getInt32(at) / 65_536)
}

/** Whether a profile says what goes without saying: many files carry one for ordinary screens. */
export const isUsual = (profile: Bytes): boolean => {
  const light = curveIn(profile)?.light
  return (
    light !== undefined &&
    [0.02, 0.2, 0.5, 0.8].every((value) => isNear(light(value), shown(value))) &&
    Object.entries(usual).every(([name, place]) =>
      positionIn(profile, name)?.every((value, axis) => isNear(value, place[axis] ?? 0)),
    )
  )
}

/** Screens turn half of the highest number into a fifth of the light. This is far from it. */
const even = 0.35

const points = 1024

/** The curve of screens as a table, which every version of a profile may have. */
const screenCurve = (): Bytes => {
  const curve = new Uint8Array(12 + points * 2)
  const view = new DataView(curve.buffer)
  curve.set(new TextEncoder().encode("curv"))
  view.setUint32(8, points)
  for (let at = 0; at < points; at += 1) {
    view.setUint16(12 + at * 2, Math.round(shown(at / (points - 1)) * 65_535))
  }
  return curve
}

/**
 * Colors whose numbers grow with the light, or nearly so, moved to the curve of screens: what the
 * pixels have to become, and the profile that fits them then. White would mix far too strongly with
 * them otherwise, and a JPG would lose their dark parts. `undefined` if that isn't so.
 */
export const onScreen = (profile: Bytes): { profile: Bytes; tone: Tone } | undefined => {
  const { own, light } = curveIn(profile) ?? {}
  if (own === undefined || light === undefined || !(light(0.5) > even)) return undefined

  // Each part starts at a multiple of four.
  const start = Math.ceil(profile.length / 4) * 4
  const curve = screenCurve()
  const moved = new Uint8Array(start + curve.length)
  moved.set(profile)
  moved.set(curve, start)
  const view = new DataView(moved.buffer)
  view.setUint32(0, moved.length)
  for (const { entry } of own) {
    view.setUint32(entry + 4, start)
    view.setUint32(entry + 8, curve.length)
  }
  // Its checksum is no longer right. Zeros stand for none.
  moved.fill(0, 84, 100)
  return { profile: moved, tone: (value) => stored(light(value)) }
}
