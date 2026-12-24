import type { Size } from "@trustytoolkit/image/pixels"

/** The part of a picture to keep, in whole pixels of the picture. It never reaches past its edges. */
export type Area = Size & { left: number; top: number }

/** What a person takes hold of: an edge has one side, and a corner two. */
export type Handle = { x: -1 | 0 | 1; y: -1 | 0 | 1 }

export type Point = { x: number; y: number }

export type Side = "left" | "top" | "width" | "height"

const clamp = (value: number, least: number, most: number): number =>
  Math.min(Math.max(Math.round(value), least), most)

/** The size closest to the wanted one that has the proportions and stays within the limit. */
const shaped = (
  { width, height }: Partial<Size>,
  proportions: Size | undefined,
  limit: Size,
): Size => {
  if (proportions === undefined) {
    return {
      width: clamp(width ?? limit.width, 1, limit.width),
      height: clamp(height ?? limit.height, 1, limit.height),
    }
  }
  const ratio = proportions.width / proportions.height
  const wanted = Math.max(width ?? 0, (height ?? 0) * ratio)
  const most = Math.min(limit.width, limit.height * ratio)
  // The side that was asked for is exact. Only the other one is rounded.
  if (width === undefined || wanted > width) {
    const exact = clamp(Math.min(wanted, most) / ratio, 1, limit.height)
    return { width: clamp(exact * ratio, 1, limit.width), height: exact }
  }
  const exact = clamp(Math.min(wanted, most), 1, limit.width)
  return { width: exact, height: clamp(exact / ratio, 1, limit.height) }
}

/** The same size, moved as far as it has to be to lie within the picture. */
const within = ({ left, top, width, height }: Area, picture: Size): Area => ({
  left: clamp(left, 0, picture.width - width),
  top: clamp(top, 0, picture.height - height),
  width,
  height,
})

export const move = (area: Area, by: Point, picture: Size): Area =>
  within({ ...area, left: area.left + by.x, top: area.top + by.y }, picture)

/** How far a side can go from the one across from it, which stays where it is. */
const room = (direction: -1 | 0 | 1, start: number, length: number, whole: number): number => {
  if (direction === 0) return whole
  return direction === 1 ? whole - start : start + length
}

/** Moves an edge or a corner. With proportions the other side follows. */
export const pull = (
  area: Area,
  { x, y }: Handle,
  by: Point,
  picture: Size,
  proportions?: Size,
): Area => {
  const { left, top, width, height } = area
  const free = proportions === undefined
  const size = shaped(
    {
      ...((x !== 0 || free) && { width: width + x * by.x }),
      ...((y !== 0 || free) && { height: height + y * by.y }),
    },
    proportions,
    {
      width: room(x, left, width, picture.width),
      height: room(y, top, height, picture.height),
    },
  )
  return within(
    {
      left: x === -1 ? left + width - size.width : left,
      top: y === -1 ? top + height - size.height : top,
      ...size,
    },
    picture,
  )
}

/** The largest frame with these proportions, around the middle of the one before where it can be. */
export const fit = (area: Area, picture: Size, proportions: Size): Area => {
  const size = shaped(picture, undefined, picture)
  const wide = size.width * proportions.height > size.height * proportions.width
  const { width, height } = shaped(
    wide ? { height: size.height } : { width: size.width },
    proportions,
    picture,
  )
  return within(
    {
      left: area.left + (area.width - width) / 2,
      top: area.top + (area.height - height) / 2,
      width,
      height,
    },
    picture,
  )
}

const margin = 0.1

/** Where the frame starts: a little inside of the picture, so that all of it can be seen. */
export const begin = (picture: Size, proportions?: Size): Area => {
  const inset = {
    left: Math.floor(picture.width * margin),
    top: Math.floor(picture.height * margin),
  }
  const area = {
    ...inset,
    width: picture.width - 2 * inset.left,
    height: picture.height - 2 * inset.top,
  }
  return proportions ? fit(area, picture, proportions) : area
}

export type Range = { least: number; most: number }

/** The numbers that can be typed for a side. What the frame is now doesn't narrow them. */
export const rangeOf = (side: Side, picture: Size, proportions?: Size): Range => {
  if (side === "left") return { least: 0, most: picture.width - 1 }
  if (side === "top") return { least: 0, most: picture.height - 1 }
  return { least: 1, most: shaped({ [side]: picture[side] }, proportions, picture)[side] }
}

/** Sets one number exactly. The others give way where they have to. */
export const set = (
  area: Area,
  side: Side,
  value: number,
  picture: Size,
  proportions?: Size,
): Area => {
  if (side === "left" || side === "top") {
    const moved = { ...area, [side]: value }
    const limit = { width: picture.width - moved.left, height: picture.height - moved.top }
    if (area.width <= limit.width && area.height <= limit.height) return moved
    if (proportions === undefined) return { ...moved, ...shaped(area, undefined, limit) }
    const lead = side === "left" ? "width" : "height"
    return { ...moved, ...shaped({ [lead]: area[lead] }, proportions, limit) }
  }
  const size =
    proportions === undefined
      ? { width: area.width, height: area.height, [side]: value }
      : shaped({ [side]: value }, proportions, picture)
  return within({ ...area, ...size }, picture)
}

export const isSame = (one: Area, other: Area): boolean =>
  one.left === other.left &&
  one.top === other.top &&
  one.width === other.width &&
  one.height === other.height

export const isWhole = (area: Area, picture: Size): boolean =>
  area.width === picture.width && area.height === picture.height

const directions: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

const leap = 10

/** Up is up, as for the arrows. A browser would add to the distance from the top. */
const pages: Partial<Record<string, -1 | 1>> = { PageUp: -1, PageDown: 1 }

type Press = { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }

/**
 * How far a key moves what has focus, in pixels of the picture. `step` is how many of them one on
 * the screen shows, so that a press can be seen on a large photo too. Page Up and Page Down go a
 * tenth of `height`, if there is one.
 */
export const stepOf = (press: Press, step: number, height?: number): Point | undefined => {
  if (press.ctrlKey || press.metaKey || press.altKey) return undefined
  const page = pages[press.key]
  if (page !== undefined && height !== undefined) {
    return { x: 0, y: page * Math.max(1, Math.round(height / 10)) }
  }
  const direction = directions[press.key]
  if (direction === undefined) return undefined
  const by = Math.max(1, Math.round(step)) * (press.shiftKey ? leap : 1)
  return { x: direction.x * by, y: direction.y * by }
}
