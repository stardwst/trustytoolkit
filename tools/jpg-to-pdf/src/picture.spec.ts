import { describe, expect, it } from "@trustytoolkit/utils/test"

import { formatOf, uprightSize } from "./picture.ts"

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

describe("formatOf", () => {
  it("goes by what is in the file", () => {
    expect(formatOf(bytes("\xff\xd8\xff\xe0"))).toBe("jpeg")
    expect(formatOf(bytes("\x89PNG\r\n\x1a\n"))).toBe("png")
    expect(formatOf(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp")
    expect(formatOf(bytes("\0\0\0\x18ftypheic"))).toBe("heic")
  })

  it("doesn't take other files for images", () => {
    expect(formatOf(bytes("RIFF\0\0\0\0WAVE"))).toBeUndefined()
    expect(formatOf(bytes("\0\0\0\x18ftypmp42"))).toBeUndefined()
    expect(formatOf(bytes("%PDF-1.7"))).toBeUndefined()
    expect(formatOf(bytes(""))).toBeUndefined()
  })
})

describe("uprightSize", () => {
  it("swaps the sides of a photo that lies on its side", () => {
    expect(uprightSize({ width: 4, height: 3, orientation: 3 })).toEqual({ width: 4, height: 3 })
    expect(uprightSize({ width: 4, height: 3, orientation: 6 })).toEqual({ width: 3, height: 4 })
  })
})
