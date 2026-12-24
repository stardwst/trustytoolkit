import type { Size } from "@trustytoolkit/image/pixels"

/** A pixel of the picture, counted from 0. */
export type Point = { left: number; top: number }

const clamp = (value: number, most: number) => Math.min(Math.max(Math.floor(value), 0), most)

/** The pixel at a place, or the closest one if it is beside the picture. */
export const pixelAt = ({ left, top }: Point, { width, height }: Size): Point => ({
  left: clamp(left, width - 1),
  top: clamp(top, height - 1),
})

const arrows: Record<string, Point> = {
  ArrowLeft: { left: -1, top: 0 },
  ArrowRight: { left: 1, top: 0 },
  ArrowUp: { left: 0, top: -1 },
  ArrowDown: { left: 0, top: 1 },
}

/** Where a key moves to: by one pixel, and with Shift by a twentieth of the picture's longer side. */
export const step = (
  point: Point,
  { key, shiftKey }: { key: string; shiftKey: boolean },
  picture: Size,
): Point | undefined => {
  const arrow = arrows[key]
  if (arrow === undefined) return undefined
  const by = shiftKey ? Math.max(1, Math.round(Math.max(picture.width, picture.height) / 20)) : 1
  return pixelAt({ left: point.left + arrow.left * by, top: point.top + arrow.top * by }, picture)
}

/** What was typed, if it is the number of a pixel there. */
export const numberIn = (text: string, length: number): number | undefined => {
  const value = /^\s*\d+\s*$/.test(text) ? Number(text) : undefined
  return value !== undefined && value < length ? value : undefined
}
