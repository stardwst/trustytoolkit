import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { codes, type Color } from "./color.ts"

const color = (red: number, green: number, blue: number, alpha = 255): Color => ({
  red,
  green,
  blue,
  alpha,
})

const written = (value: Color) => [codes.hex(value), codes.rgb(value), codes.hsl(value)]

describe("codes", () => {
  context("when the color is opaque", () => {
    it("writes it in each way", () => {
      expect(written(color(0, 101, 95))).toEqual([
        "#00655f",
        "rgb(0, 101, 95)",
        "hsl(176, 100%, 20%)",
      ])
      expect(written(color(255, 128, 0))).toEqual([
        "#ff8000",
        "rgb(255, 128, 0)",
        "hsl(30, 100%, 50%)",
      ])
      expect(written(color(128, 0, 255))).toEqual([
        "#8000ff",
        "rgb(128, 0, 255)",
        "hsl(270, 100%, 50%)",
      ])
    })

    it("gives grays, black and white no hue", () => {
      expect(codes.hsl(color(0, 0, 0))).toBe("hsl(0, 0%, 0%)")
      expect(codes.hsl(color(128, 128, 128))).toBe("hsl(0, 0%, 50%)")
      expect(codes.hsl(color(255, 255, 255))).toBe("hsl(0, 0%, 100%)")
    })

    it("never writes a hue of 360", () => {
      expect(codes.hsl(color(255, 0, 1))).toBe("hsl(0, 100%, 50%)")
    })
  })

  context("when something shows through", () => {
    it("says how much", () => {
      expect(written(color(255, 0, 0, 128))).toEqual([
        "#ff000080",
        "rgba(255, 0, 0, 0.5)",
        "hsla(0, 100%, 50%, 0.5)",
      ])
      expect(codes.rgb(color(0, 0, 0, 0))).toBe("rgba(0, 0, 0, 0)")
    })

    it("writes an opacity that leads back to the same color", () => {
      for (let alpha = 0; alpha < 255; alpha += 1) {
        const [, text] = /, ([\d.]+)\)$/.exec(codes.rgb(color(9, 9, 9, alpha))) ?? []
        expect(Math.round(Number(text) * 255)).toBe(alpha)
      }
    })
  })
})
