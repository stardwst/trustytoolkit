import { inflateSync } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { encode, kinds, types, type Type } from "./encode.ts"
import { glyph } from "./glyphs.ts"
import { layOut } from "./layout.ts"
import { draw, toPng } from "./png.ts"
import { toSvg } from "./svg.ts"

const samples: Record<Type, string> = {
  code128: "Order 1204",
  ean13: "5901234123457",
  upca: "036000291452",
  ean8: "96385074",
  code39: "AB-12",
  itf14: "15400141288763",
}

const drawingOf = (type: Type, labelled = true, text = samples[type]) => {
  const code = encode(text, type)
  if ("problem" in code) throw new Error(code.problem)
  return layOut(code, labelled)
}

describe("a drawing", () => {
  it("has the light edges that scanners need, with nothing in them but digits", () => {
    for (const type of types.filter((each) => each !== "itf14")) {
      const { bars, width } = drawingOf(type)
      const [left, right] = kinds[type].quiet
      expect(Math.min(...bars.map(({ x }) => x))).toBe(left)
      expect(Math.max(...bars.map((bar) => bar.x + bar.width))).toBe(width - right)
    }
  })

  it("keeps the text under the bars, inside the picture and off them", () => {
    for (const type of types) {
      const { bars, strokes, width, height, weight } = drawingOf(type)
      for (const [x, y] of strokes.flat()) {
        const [near, far] = [weight / 2, weight / 2]
        expect(x - near).toBeGreaterThanOrEqual(0)
        expect(x + far).toBeLessThanOrEqual(width)
        expect(y + far).toBeLessThanOrEqual(height)
        const touches = bars.some(
          (bar) =>
            x + far > bar.x &&
            x - near < bar.x + bar.width &&
            y + far > bar.y &&
            y - near < bar.y + bar.height,
        )
        expect(touches, `${type} at ${x}, ${y}`).toBe(false)
      }
    }
  })

  it("doesn't jump when a letter reaches below the line", () => {
    const [plain, deep] = ["AB", "gj"].map((text) => drawingOf("code128", true, text).height)
    expect(deep).toBe(plain)
  })

  it("has a glyph for each letter that can be typed", () => {
    for (let code = 33; code < 127; code += 1) {
      expect(glyph(String.fromCharCode(code)), String.fromCharCode(code)).not.toEqual([])
    }
  })
})

describe("a PNG", () => {
  it("has bars of whole pixels, and says how large to print it", async () => {
    const drawing = drawingOf("ean13")
    const { data, width } = draw(drawing, 3)
    const row = Array.from(data.subarray(width * 30, width * 31))
    expect(new Set(row)).toEqual(new Set([0, 255]))
    const edges = row.flatMap((shade, x) => (x > 0 && shade !== row[x - 1] ? [x] : []))
    expect(edges.filter((x) => x % 3 !== 0)).toEqual([])

    const bytes = Buffer.from(await (await toPng(drawing, 3, 0.33)).arrayBuffer())
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([113 * 3, drawing.height * 3])
    const at = bytes.indexOf("pHYs") + 4
    // 3 pixels in 0.33 mm, counted for a meter.
    expect([bytes.readUInt32BE(at), bytes[at + 8]]).toEqual([9091, 1])
    const packed = bytes.indexOf("IDAT")
    const rows = inflateSync(
      bytes.subarray(packed + 4, packed + 4 + bytes.readUInt32BE(packed - 4)),
    )
    expect(rows).toHaveLength((width + 1) * drawing.height * 3)
  })
})

describe("an SVG", () => {
  it("is as wide as it should be printed", () => {
    expect(toSvg(drawingOf("ean13"), 0.33)).toContain('width="37.29mm"')
  })

  context("without the text", () => {
    it("holds only bars, and never what they say", () => {
      const svg = toSvg(drawingOf("code128", false), 0.25)
      expect(svg).not.toContain("stroke")
      expect(svg).not.toContain("1204")
    })
  })
})
