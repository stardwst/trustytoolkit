import type { Matrix } from "./qr/matrix.ts"

/** The light squares around a code that the standard asks for. Scanners find its edge by them. */
export const margin = 4

export const widthOf = ({ size }: Pick<Matrix, "size">): number => size + margin * 2

/**
 * The most pixels up to `pixels` that give each square the same whole number. On a screen, squares of
 * uneven widths make some codes hard to read.
 */
export const evenWidth = (matrix: Pick<Matrix, "size">, pixels: number): number =>
  Math.max(1, Math.floor(pixels / widthOf(matrix))) * widthOf(matrix)

/** The dark squares as one shape, each run of them in a row as a rectangle. */
export const outline = ({ size, squares }: Matrix): string => {
  const runs: string[] = []
  for (let y = 0; y < size; y += 1) {
    let start = -1
    for (let x = 0; x <= size; x += 1) {
      const dark = x < size && squares[y * size + x] === 1
      if (dark && start < 0) start = x
      if (!dark && start >= 0) {
        runs.push(`M${start + margin} ${y + margin}h${x - start}v1h${start - x}z`)
        start = -1
      }
    }
  }
  return runs.join("")
}

/** An SVG file with nothing in it but the squares: no text, title or note says what it holds. */
export const toSvg = (matrix: Matrix, pixels: number): string => {
  const width = widthOf(matrix)
  const shown = evenWidth(matrix, pixels)
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${shown}" height="${shown}" viewBox="0 0 ${width} ${width}" shape-rendering="crispEdges">`,
    `<path fill="#fff" d="M0 0h${width}v${width}H0z"/>`,
    `<path fill="#000" d="${outline(matrix)}"/>`,
    "</svg>\n",
  ].join("")
}
