import type { Drawing } from "./layout.ts"

const short = (value: number): string => String(Number(value.toFixed(3)))

export const barPath = ({ bars }: Drawing): string =>
  bars.map(({ x, y, width, height }) => `M${x} ${y}h${width}v${height}h${-width}z`).join("")

/** A stroke that ends where it begins still shows, as its round ends make a dot. */
export const strokePath = ({ strokes }: Drawing): string =>
  strokes
    .map((stroke) => `M${stroke.map((point) => point.map(short).join(" ")).join("L")}`)
    .join("")

/** An SVG file as wide as it should be printed. Its text is drawn, so that it needs no font. */
export const toSvg = (drawing: Drawing, millimeters: number): string => {
  const { width, height, weight } = drawing
  const [across, down] = [width, height].map((modules) => short(modules * millimeters))
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${across}mm" height="${down}mm" viewBox="0 0 ${width} ${height}">`,
    `<path fill="#fff" d="M0 0h${width}v${height}H0z"/>`,
    `<path shape-rendering="crispEdges" d="${barPath(drawing)}"/>`,
    ...(weight === 0
      ? []
      : [
          `<path fill="none" stroke="#000" stroke-width="${short(weight)}" stroke-linecap="round" stroke-linejoin="round" d="${strokePath(drawing)}"/>`,
        ]),
    "</svg>\n",
  ].join("")
}
