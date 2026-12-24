import { four, join, latin, text, two, viewOf } from "../bytes.ts"
import { plain } from "../profile.ts"
import { reader } from "./boxes.ts"

/** What says that a further picture tells how see-through the main one is. */
export const alpha = new Set([
  "urn:mpeg:hevc:2015:auxid:1",
  "urn:mpeg:mpegB:cicp:systems:auxiliary:alpha",
])

/** The name that says what a further picture is for. */
export const purposeOf = (auxiliary: Uint8Array | undefined): string =>
  auxiliary ? reader(auxiliary.subarray(4)).word() : ""

type Written = { data: Uint8Array; device?: string; colors?: boolean; changed?: boolean }

/** As many bytes as a property has to have. */
const take = (data: Uint8Array, count: number): Uint8Array | undefined =>
  data.length >= count ? data.subarray(0, count) : undefined

const exact =
  (count: number) =>
  (data: Uint8Array): Written | undefined => {
    const own = take(data, count)
    return own && { data: own }
  }

const masked =
  (mask: number) =>
  ([value]: Uint8Array): Written | undefined =>
    value === undefined ? undefined : { data: Uint8Array.of(value & mask) }

/** Version 0 and no flags, which all of these have. */
const start = new Uint8Array(4)

const shared = (one: number, other: number): number =>
  other === 0 ? one : shared(other, one % other)

/** How wide a pixel is compared to its height, in the smallest numbers. */
const shape = (data: Uint8Array): Written | undefined => {
  if (data.length < 8) return undefined
  const [across, down] = [viewOf(data).getUint32(0), viewOf(data).getUint32(4)]
  if (across === 0 || down === 0) return undefined
  const both = shared(across, down)
  return { data: join(four(across / both), four(down / both)) }
}

/** How exact each of the colors is. */
const depth = (data: Uint8Array): Written | undefined => {
  const count = data[4] ?? 0
  const own = take(data, 5 + count)
  if (!own || count < 1 || count > 4 || own.subarray(5).some((bits) => bits > 16)) return undefined
  return { data: join(start, own.subarray(4)) }
}

/** The colors and brightness that the picture makes use of, of which each is only there if noted. */
const volume = (data: Uint8Array): Written | undefined => {
  const marks = (data[0] ?? 0) & 0x3c
  const sizes = [24, 4, 4, 4].filter((_, index) => marks & (0x20 >> index))
  const own = take(data, 1 + sizes.reduce((sum, size) => sum + size, 0))
  return own && { data: join(Uint8Array.of(marks), own.subarray(1)) }
}

const color = (data: Uint8Array): Written | undefined => {
  const type = text(data.subarray(0, 4))
  // Colors stated as numbers, which stand for a standard each.
  if (type === "nclx") {
    if (data.length < 11) return undefined
    const view = viewOf(data)
    const [first, curve, matrix] = [view.getUint16(4), view.getUint16(6), view.getUint16(8)]
    if (first > 22 || curve > 18 || matrix > 17) return undefined
    return {
      data: join(
        latin("nclx"),
        two(first),
        two(curve),
        two(matrix),
        Uint8Array.of((data[10] ?? 0) & 0x80),
      ),
    }
  }
  if (type !== "prof" && type !== "rICC") return undefined
  const own = plain(data.subarray(4))
  return (
    own && {
      data: join(data.subarray(0, 4), own.profile),
      colors: true,
      changed: own.changed && own.device === undefined,
      ...(own.device === undefined ? {} : { device: own.device }),
    }
  )
}

const purpose = (data: Uint8Array): Written | undefined => {
  const name = purposeOf(data)
  return alpha.has(name) ? { data: join(start, latin(`${name}\0`)) } : undefined
}

/** Which layer to show. Photos have only one, so it is that or any. */
const layer = (data: Uint8Array): Written | undefined => {
  if (data.length < 2) return undefined
  const value = viewOf(data).getUint16(0)
  return value === 0 || value === 0xffff ? { data: two(value) } : undefined
}

const size = (data: Uint8Array): Written | undefined => {
  const own = take(data, 12)
  return own && { data: join(start, own.subarray(4)) }
}

/**
 * The properties that decide what a picture looks like, each written anew from its numbers. What a
 * decoder needs to know first is among them too, but has more to it.
 */
export const writers: Record<string, (data: Uint8Array) => Written | undefined> = {
  ispe: size,
  irot: masked(3),
  imir: masked(1),
  clap: exact(32),
  pixi: depth,
  pasp: shape,
  colr: color,
  auxC: purpose,
  lsel: layer,
  clli: exact(4),
  mdcv: exact(24),
  cclv: volume,
}

/** Only screens that are brighter than usual go by these. */
export const bright = new Set(["clli", "mdcv", "cclv"])

export const isBright = (data: Uint8Array | undefined): boolean =>
  data !== undefined &&
  data.length >= 11 &&
  text(data.subarray(0, 4)) === "nclx" &&
  [16, 18].includes(viewOf(data).getUint16(6))
