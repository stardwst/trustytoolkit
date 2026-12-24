const linear = Float64Array.from({ length: 256 }, (_, value) => {
  const share = value / 255
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
})

const encoded = (light: number): number => {
  const share = light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055
  return Math.round(255 * Math.min(1, Math.max(0, share)))
}

/** Oklab makes too much of the steps next to black. This is how its author corrects that. */
const [low, bend] = [0.206, 0.03]
const slope = (1 + low) / (1 + bend)

const evened = (light: number): number => {
  const part = slope * light - low
  return (part + Math.sqrt(part * part + 4 * bend * slope * light)) / 2
}

const uneven = (light: number): number => (light * (light + low)) / (slope * (light + bend))

/**
 * Writes a color in Oklab, by Björn Ottosson, to a place in a list: lightness, green to red and blue to
 * yellow. There, how far two colors are from each other is about how different they look.
 */
export const toLab = (color: number, list: Float32Array, at: number): void => {
  const red = linear[color & 255]!
  const green = linear[(color >> 8) & 255]!
  const blue = linear[(color >> 16) & 255]!
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue)
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue)
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue)
  list[at] = evened(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s)
  list[at + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  list[at + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
}

export const fromLab = (lightness: number, a: number, b: number): number => {
  const light = uneven(lightness)
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3
  const red = encoded(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const green = encoded(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const blue = encoded(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  return red | (green << 8) | (blue << 16)
}
