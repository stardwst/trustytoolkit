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
    // What the standards ask for, and not what the code says it has.
    for (const [type, left, right] of [
      ["code128", 10, 10],
      ["ean13", 11, 7],
      ["upca", 9, 9],
      ["ean8", 7, 7],
      ["code39", 10, 10],
    ] as const) {
      const { bars, width } = drawingOf(type)
      expect(Math.min(...bars.map(({ x }) => x))).toBe(left)
      expect(Math.max(...bars.map((bar) => bar.x + bar.width))).toBe(width - right)
    }
  })

  it("has a frame around an ITF-14, as far from the bars as the light edges reach", () => {
    const { bars, width } = drawingOf("itf14")
    const [first, ...rest] = bars.filter(({ height }) => height === 65)
    expect(first?.x).toBe(5 + 10)
    expect(rest.at(-1)).toMatchObject({ x: width - 5 - 10 - 1, width: 1 })
    expect(bars.filter((bar) => bar.width === width)).toHaveLength(2)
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

describe("an ITF-14", () => {
  it("has whole pixels in each size, though its wide bars are 2.5 modules", () => {
    for (const scale of [2, 4, 8]) {
      const { data, width } = draw(drawingOf("itf14"), scale)
      const row = Array.from(data.subarray(width * scale * 30, width * (scale * 30 + 1)), (shade) =>
        shade === 0 ? "1" : "0",
      ).join("")
      const runs = row.match(/1+|0+/g)?.map((run) => run.length)
      expect(row).toHaveLength(150.5 * scale)
      // Without the frame and the light edges.
      expect(new Set(runs?.slice(2, -2))).toEqual(new Set([scale, scale * 2.5]))
    }
  })
})

describe("an SVG", () => {
  it("is as large as it should be printed", () => {
    // Millimeters: the whole width, and the least height of the bars. GS1 has 22.85 for shops, 18.23 for an
    // EAN-8 and 31.75 for boxes, and Code 128 and Code 39 should have at least 15% of their width.
    for (const [type, across, high] of [
      ["code128", 50.82, 15],
      ["ean13", 37.29, 22.85],
      ["upca", 37.29, 22.85],
      ["ean8", 26.73, 18.23],
      ["code39", 43.23, 15],
      ["itf14", 74.5, 31.75],
    ] as const) {
      const drawing = drawingOf(type)
      const svg = toSvg(drawing, kinds[type].module.usual)
      expect(Number(/ width="([\d.]+)mm"/.exec(svg)?.[1]), type).toBeCloseTo(across, 1)
      expect(Number(/viewBox="0 0 ([\d.]+)/.exec(svg)?.[1]), type).toBe(drawing.width)
      const least = Math.min(
        ...drawing.bars.filter((bar) => bar.x > 5 && bar.width < 5).map((bar) => bar.height),
      )
      const tall = (least * across) / drawing.width
      expect(tall, type).toBeGreaterThanOrEqual(high)
      expect(tall, type).toBeLessThan(high + 2)
    }
  })

  context("without the text", () => {
    it("holds only bars, and never what they say", () => {
      const svg = toSvg(drawingOf("code128", false), 0.25)
      expect(svg).not.toContain("stroke")
      expect(svg).not.toContain("1204")
    })
  })
})
