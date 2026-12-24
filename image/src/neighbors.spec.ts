import { describe, expect, it } from "@trustytoolkit/utils/test"

import { knownBy, knownIn } from "./neighbors.ts"

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

describe("telling what kind of picture a file is", () => {
  it("goes by its content", () => {
    expect(knownIn(bytes("\xff\xd8\xff\xe0"))).toBe("jpeg")
    expect(knownIn(bytes("\x89PNG\r\n\x1a\n"))).toBe("png")
    expect(knownIn(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp")
    expect(knownIn(bytes("\0\0\0\x18ftypheic"))).toBe("heic")
    expect(knownIn(bytes("\0\0\0\x18ftypavif"))).toBeUndefined()
    expect(knownIn(bytes("RIFF\0\0\0\0WAVE"))).toBeUndefined()
    expect(knownIn(bytes(""))).toBeUndefined()
  })

  it("goes by its name where it isn't opened", () => {
    expect(knownBy("IMG_0001.HEIC")).toBe("heic")
    expect(knownBy("photo.of.png.jpeg")).toBe("jpeg")
    expect(knownBy("scan.pdf")).toBeUndefined()
    expect(knownBy("png")).toBeUndefined()
  })
})
