import { crc32 } from "node:zlib"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { concat, exif, jpeg, png, webp } from "./fixtures.ts"
import { pngChunks, webpChunks } from "./inspect.ts"
import { clean, isSideways, leveled, orientationIn, orientationOf } from "./metadata.ts"

const read = (bytes: Uint8Array | undefined): string => String.fromCharCode(...(bytes ?? []))
const place = "52.2297 N"

describe("orientationOf", () => {
  /** The same data with other bytes from `at` on. */
  const changed = (at: number, ...bytes: number[]) => {
    const data = exif(6)
    data.set(bytes, at)
    return data
  }

  it("reads the number in either byte order", () => {
    const big = concat("MM", [0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 8, 0, 0])
    expect(orientationOf(exif(6))).toBe(6)
    expect(orientationOf(big)).toBe(8)
  })

  it("reads it behind the name that a JPG puts first, which some programs copy into a PNG", () => {
    expect(orientationOf(concat("Exif\0\0", exif(6)))).toBe(6)
  })

  context("when the data is cut off", () => {
    it("takes the picture for upright, even if the number itself is still there", () => {
      const end = 22
      expect(orientationOf(exif(6).subarray(0, end))).toBe(6)
      for (let length = 0; length < end; length += 1) {
        expect(orientationOf(exif(6).subarray(0, length)), `${length} bytes`).toBe(1)
      }
    })
  })

  context("when the data is damaged", () => {
    it("takes the picture for upright, as every browser does", () => {
      expect(orientationOf(changed(1, 0x4d)), "byte order").toBe(1)
      expect(orientationOf(changed(0, 0x58, 0x58)), "no byte order").toBe(1)
      expect(orientationOf(changed(2, 0)), "not a TIFF file").toBe(1)
      expect(orientationOf(changed(4, 0xff, 0xff)), "nothing where it points").toBe(1)
      expect(orientationOf(changed(12, 4)), "another kind of number").toBe(1)
      expect(orientationOf(changed(14, 2)), "two numbers").toBe(1)
      expect(orientationOf(changed(18, 9)), "no such orientation").toBe(1)
    })
  })
})

describe("clean", () => {
  context("when the image is a JPG", () => {
    it("takes out the place, notes and other pictures, and keeps the colors", () => {
      const text = read(clean(jpeg({ after: "a video" }), "jpeg"))
      for (const gone of [place, "xap", "MPF", "made by", "a video"]) {
        expect(text).not.toContain(gone)
      }
      expect(text).toContain("JFIF")
      expect(text).toContain("ICC_PROFILE\0P3")
      expect(text.endsWith("\u0004\u00ff\0\u0005\u00ff\u00d0\u0006\u00ff\u00d9")).toBe(true)
    })

    it("changes nothing that is left when it is done again", () => {
      const once = clean(jpeg({ orientation: 6 }), "jpeg")
      expect(clean(once ?? new Uint8Array(), "jpeg")).toEqual(once)
    })

    it("still says how the camera was held", () => {
      expect(read(clean(jpeg(), "jpeg"))).not.toContain("Exif")
      expect(read(clean(jpeg({ orientation: 6 }), "jpeg"))).toContain(
        "Exif\0\0MM\0*\0\0\0\u0008\0\u0001\u0001\u0012\0\u0003\0\0\0\u0001\0\u0006",
      )
    })

    it("goes by the first of two notes about how it is turned, as browsers do", () => {
      const start = concat([0xff, 0xd8], [0xff, 0xe0, 0, 11], "JFIF\0rest").length
      const end = start + 4 + concat("Exif\0\0", exif(1)).length
      const both = (first: number, second: number) => {
        const [one, other] = [jpeg({ orientation: first }), jpeg({ orientation: second })]
        return concat(one.subarray(0, end), other.subarray(start, end), one.subarray(end))
      }
      expect(clean(both(6, 1), "jpeg")).toEqual(clean(jpeg({ orientation: 6 }), "jpeg"))
      expect(clean(both(1, 6), "jpeg")).toEqual(clean(jpeg(), "jpeg"))
    })
  })

  context("when the image is a PNG", () => {
    const file = png([
      ["iCCP", "P3"],
      ["tEXt", "Comment by someone"],
      ["eXIf", exif(3)],
    ])

    it("takes out notes, and keeps colors and orientation", () => {
      const cleaned = clean(file, "png") ?? new Uint8Array()
      const chunks = [...pngChunks(cleaned)]
      expect(chunks.map(({ name }) => name)).toEqual(["IHDR", "eXIf", "iCCP", "IDAT", "IEND"])
      expect(read(cleaned)).not.toContain(place)
    })

    it("gives the part it writes a valid checksum", () => {
      const cleaned = clean(file, "png") ?? new Uint8Array()
      const { start, end } = [...pngChunks(cleaned)].find(({ name }) => name === "eXIf")!
      const view = new DataView(cleaned.buffer)
      expect(view.getUint32(end - 4)).toBe(crc32(cleaned.subarray(start + 4, end - 4)))
    })
  })

  context("when the image is a WebP", () => {
    // Its header says that it has a color profile, EXIF and XMP.
    const header = concat([0x20 | 8 | 4], "012345678")

    it("takes out notes, and says so in its header", () => {
      const file = webp(
        ["VP8X", header],
        ["ICCP", "P3 "],
        ["VP8 ", "photo"],
        ["EXIF", exif(1)],
        ["XMP ", "<gps/>"],
      )
      const cleaned = clean(file, "webp") ?? new Uint8Array()
      const chunks = [...webpChunks(cleaned)]
      expect(chunks.map(({ name }) => name)).toEqual(["VP8X", "ICCP", "VP8 "])
      expect(chunks[0]?.data[0]).toBe(0x20)
      expect(new DataView(cleaned.buffer).getUint32(4, true)).toBe(cleaned.length - 8)
    })
  })

  context("when a WebP says that it is turned", () => {
    it("keeps that, and nothing else", () => {
      const file = webp(["VP8X", concat([8], "012345678")], ["VP8 ", "photo"], ["EXIF", exif(6)])
      const cleaned = clean(file, "webp") ?? new Uint8Array()
      expect(orientationIn(cleaned, "webp")).toBe(6)
      expect(read(cleaned)).not.toContain(place)
      expect(isSideways(cleaned, "webp")).toBe(true)
    })

    it("counts as sideways, unlike a JPG that browsers turn themselves", () => {
      const level = webp(["VP8X", concat([8], "012345678")], ["VP8 ", "photo"], ["EXIF", exif(1)])
      expect(isSideways(level, "webp")).toBe(false)
      expect(isSideways(jpeg({ orientation: 6 }), "jpeg")).toBe(false)
    })
  })

  context("when a PNG says that it is turned", () => {
    it("counts as sideways too, as not every browser turns it", () => {
      expect(isSideways(png([["eXIf", exif(6)]]), "png")).toBe(true)
      expect(isSideways(png([["eXIf", exif(1)]]), "png")).toBe(false)
      expect(isSideways(png(), "png")).toBe(false)
    })
  })

  context("when a file isn't put together as it should be", () => {
    it("gives nothing back, so that nobody takes it for clean", () => {
      expect(clean(jpeg().subarray(0, -2), "jpeg")).toBeUndefined()
      expect(clean(png().subarray(0, 40), "png")).toBeUndefined()
    })
  })
})

describe("a picture that says how it is turned", () => {
  const files = {
    png: png([
      ["iCCP", "P3"],
      ["eXIf", exif(6)],
    ]),
    webp: webp(["VP8X", concat([8], "012345678")], ["VP8 ", "photo"], ["EXIF", exif(6)]),
  }

  for (const format of ["png", "webp"] as const) {
    context(`when it is a ${format}`, () => {
      it("no longer says so once it is leveled, and is otherwise the same", () => {
        expect(orientationIn(files[format], format)).toBe(6)
        const level = leveled(files[format], format)
        expect(orientationIn(level, format)).toBe(1)
        expect(read(level)).toContain(format === "png" ? "pixels" : "photo")
      })

      it("counts as upright if the end is missing", () => {
        expect(orientationIn(files[format].subarray(0, 30), format)).toBe(1)
      })
    })
  }
})
