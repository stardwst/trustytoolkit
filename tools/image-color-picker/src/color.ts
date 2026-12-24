/** Red, green and blue from 0 to 255, and how opaque the color is, also up to 255. */
export type Color = { red: number; green: number; blue: number; alpha: number }

const pair = (value: number) => value.toString(16).padStart(2, "0")

/** Opacity from 0 to 1, with as few digits as lead back to the same of 256 steps. */
const opacity = (alpha: number): string => {
  const short = (alpha / 255).toFixed(2)
  return String(
    Number(Math.round(Number(short) * 255) === alpha ? short : (alpha / 255).toFixed(3)),
  )
}

const toHex = ({ red, green, blue, alpha }: Color): string =>
  `#${[red, green, blue, ...(alpha === 255 ? [] : [alpha])].map(pair).join("")}`

const toRgb = ({ red, green, blue, alpha }: Color): string =>
  alpha === 255
    ? `rgb(${red}, ${green}, ${blue})`
    : `rgba(${red}, ${green}, ${blue}, ${opacity(alpha)})`

const hueOf = ({ red, green, blue }: Color, most: number, range: number): number => {
  if (range === 0) return 0
  if (most === red) return ((green - blue) / range + 6) % 6
  return most === green ? (blue - red) / range + 2 : (red - green) / range + 4
}

const toHsl = (color: Color): string => {
  const { red, green, blue, alpha } = color
  const most = Math.max(red, green, blue)
  const least = Math.min(red, green, blue)
  const range = most - least
  const light = (most + least) / 510
  const saturation = range === 0 ? 0 : range / 255 / (1 - Math.abs(2 * light - 1))
  // A hue of 359.6 is as red as 0.
  const hue = Math.round(hueOf(color, most, range) * 60) % 360
  const parts = [hue, `${Math.round(saturation * 100)}%`, `${Math.round(light * 100)}%`]
  return alpha === 255 ? `hsl(${parts.join(", ")})` : `hsla(${parts.join(", ")}, ${opacity(alpha)})`
}

/** The ways to write a color, as CSS and design programs read them. */
export const codes = { hex: toHex, rgb: toRgb, hsl: toHsl }

export type Code = keyof typeof codes
