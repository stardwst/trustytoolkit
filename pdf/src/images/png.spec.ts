import { pngChunk } from "@trustytoolkit/image/chunk"
import { describe, expect, it } from "@trustytoolkit/utils/test"

import { withoutNotes } from "./png.ts"

const bytes = (text: string): Uint8Array => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

const png = (...names: string[]) =>
  new Uint8Array(
    [bytes("\u0089PNG\r\n\u001a\n")]
      .concat(names.map((name) => pngChunk(name, bytes(`${name} data`))))
      .flatMap((part) => Array.from(part)),
  )

describe("withoutNotes", () => {
  it.each([
    ["Firefox", ["IHDR", "deBG", "IDAT", "IDAT", "IEND"]],
    ["WebKit", ["IHDR", "sRGB", "sBIT", "IDAT", "IDAT", "IEND"]],
    ["a browser to come", ["IHDR", "eXIf", "tEXt", "IDAT", "tIME", "IDAT", "IEND"]],
  ])("takes out what %s noted, and nothing else", (_, names) => {
    expect(withoutNotes(png(...names))).toEqual(png("IHDR", "IDAT", "IDAT", "IEND"))
  })

  it("keeps the colors of a picture that lists them", () => {
    const listed = png("IHDR", "PLTE", "tRNS", "IDAT", "IEND")
    expect(withoutNotes(listed)).toEqual(listed)
  })
})
