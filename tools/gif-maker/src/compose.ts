import type { Pixels, Size } from "@trustytoolkit/image/pixels"

import type { Picture } from "./gif/animate.ts"
import type { Area } from "./gif/write.ts"

/** Which part of a picture goes where in the GIF. It keeps its shape. */
export type Placement = { from: Area; to: Area }

const middle = (whole: number, part: number): number => Math.round((whole - part) / 2)

const centered = (whole: Size, { width, height }: Size): Area => ({
  left: middle(whole.width, width),
  top: middle(whole.height, height),
  width,
  height,
})

const within = (length: number, most: number): number =>
  Math.min(most, Math.max(1, Math.round(length)))

/** How large the whole picture is in the GIF. */
const fitted = (picture: Size, gif: Size): Size => {
  const share = Math.min(gif.width / picture.width, gif.height / picture.height)
  return {
    width: within(picture.width * share, gif.width),
    height: within(picture.height * share, gif.height),
  }
}

/**
 * Whether `fit` and `fill` make a difference. The sides of the GIF are whole pixels, so it hardly ever
 * has a picture's shape exactly. If either side is right to a pixel, the shape is the same.
 */
export const isOtherShape = (picture: Size, gif: Size): boolean =>
  Math.abs((picture.height * gif.width) / picture.width - gif.height) > 1.5 &&
  Math.abs((picture.width * gif.height) / picture.height - gif.width) > 1.5

/**
 * `fit` shows the whole picture, with space beside it. `fill` leaves no space, and cuts edges off. A
 * picture of the GIF's own shape always fills it.
 */
export const place = (picture: Size, gif: Size, fitting: "fit" | "fill"): Placement => {
  if (fitting === "fit" && isOtherShape(picture, gif)) {
    return { from: centered(picture, picture), to: centered(gif, fitted(picture, gif)) }
  }
  const share = Math.max(gif.width / picture.width, gif.height / picture.height)
  const size = {
    width: within(gif.width / share, picture.width),
    height: within(gif.height / share, picture.height),
  }
  return { from: centered(picture, size), to: centered(gif, gif) }
}

/** So much larger is only what rounding does, and nobody sees it. */
const hardly = 1.01

export const isEnlarged = ({ from, to }: Placement): boolean =>
  to.width > from.width * hardly || to.height > from.height * hardly

const solid = 0xff000000
/** From here on, a pixel is more solid than see-through. */
const half = 128

/** `#rrggbb` as a pixel of a GIF. */
export const pixelOf = (color: string): number => {
  const value = Number.parseInt(color.slice(1), 16)
  const swapped = (value >> 16) | (value & 0xff00) | ((value & 255) << 16)
  return (swapped | solid) >>> 0
}

/**
 * Puts a picture into one of the GIF's size. With a background, what is see-through shows it. Without
 * one, pixels that are at least half solid become solid, and the others vanish.
 */
export const compose = (
  { width, height, data }: Pixels,
  { left, top }: Pick<Area, "left" | "top">,
  gif: Size,
  background: string | undefined,
): Picture => {
  const under = background === undefined ? 0 : pixelOf(background)
  const [baseRed, baseGreen, baseBlue] = [under & 255, (under >> 8) & 255, (under >> 16) & 255]
  const picture = new Uint32Array(gif.width * gif.height).fill(under)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4
      const alpha = data[from + 3]!
      let red = data[from]!
      let green = data[from + 1]!
      let blue = data[from + 2]!
      if (under === 0 && alpha < half) continue
      if (under !== 0 && alpha < 255) {
        const share = alpha / 255
        red = Math.round(baseRed + (red - baseRed) * share)
        green = Math.round(baseGreen + (green - baseGreen) * share)
        blue = Math.round(baseBlue + (blue - baseBlue) * share)
      }
      picture[(y + top) * gif.width + x + left] = red | (green << 8) | (blue << 16) | solid
    }
  }
  return picture
}
