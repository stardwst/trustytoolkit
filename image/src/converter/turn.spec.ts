import { describe, expect, it } from "@trustytoolkit/utils/test"

import type { Picture } from "./picture.ts"
import { turnUpright } from "./turn.ts"

/** Rows of letters, each a gray pixel. The rows have a pixel of padding. */
const picture = (...rows: string[]): Picture => {
  const width = rows[0]?.length ?? 0
  const pixels = rows.flatMap((row) =>
    [...row, "-"].flatMap((letter) => {
      const value = letter.charCodeAt(0)
      return [value, value, value, 255]
    }),
  )
  return { width, height: rows.length, stride: (width + 1) * 4, pixels: Uint8Array.from(pixels) }
}

const lettersOf = ({ width, height, stride, pixels }: Picture): string[] =>
  Array.from({ length: height }, (_, y) =>
    String.fromCharCode(
      ...Array.from({ length: width }, (_x, x) => pixels[y * stride + x * 4] ?? 0),
    ),
  )

describe("turning a picture upright", () => {
  it("undoes each way of holding a camera", () => {
    // The letter F, as a camera saves it for each of the eight.
    const upright = ["###", "#..", "##.", "#.."]
    const saved: Record<number, string[]> = {
      1: upright,
      2: ["###", "..#", ".##", "..#"],
      3: ["..#", ".##", "..#", "###"],
      4: ["#..", "##.", "#..", "###"],
      5: ["####", "#.#.", "#..."],
      6: ["#...", "#.#.", "####"],
      7: ["...#", ".#.#", "####"],
      8: ["####", ".#.#", "...#"],
    }
    for (const [orientation, rows] of Object.entries(saved)) {
      expect(lettersOf(turnUpright(picture(...rows), Number(orientation)))).toEqual(upright)
    }
  })
})
