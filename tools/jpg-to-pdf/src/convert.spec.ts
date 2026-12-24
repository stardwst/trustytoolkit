import { join, latin } from "@trustytoolkit/image/clean/bytes"
import * as make from "@trustytoolkit/image/clean/fixtures"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { readWhole } from "./convert.ts"

const { isIn, secret, segment } = make

describe("an image that goes into a PDF as it is", () => {
  it("leaves out what is hidden in the file, also in the parts that the picture needs", async () => {
    const photo = make.withSegments(
      segment(0xe0, "JFIF\0", Uint8Array.of(1, 1, 0, 0, 1, 0, 1, 0, 0), secret),
      segment(0xe1, "Exif\0\0", make.exif({ orientation: 6 })),
      segment(0xe2, "ICC_PROFILE\0\x01\x01", make.profile()),
    )
    const bytes = join(photo.subarray(0, -2), latin(secret), photo.subarray(-2))
    const picture = await readWhole({ file: new Blob([bytes]), bytes, format: "jpeg" })
    expect(picture).toMatchObject({ orientation: 6, encoding: "jpeg" })
    const data = new Uint8Array((await picture?.data.arrayBuffer()) ?? bytes)
    expect(isIn(data, secret)).toBe(false)
    const color = picture?.color
    const profile = color && "profile" in color ? color.profile?.data : undefined
    expect(profile).toBeDefined()
    expect(isIn(profile ?? bytes, secret)).toBe(false)
  })

  it("is turned as the list shows it, also by a note that browsers don't follow", async () => {
    const note = make.pngChunk("eXIf", make.exif({ orientation: 6 }))
    note.set([1, 2, 3, 4], note.length - 4)
    const bytes = make.png([note])
    const picture = await readWhole({ file: new Blob([bytes]), bytes, format: "png" })
    expect(picture?.orientation).toBe(6)
  })

  context("when the file holds more than can be accounted for", () => {
    it("has to be drawn anew", async () => {
      const bytes = join(
        make.pngStart,
        make.pngHeader,
        make.pngChunk("IDAT", make.pixels, secret),
        make.pngChunk("IEND"),
      )
      expect(await readWhole({ file: new Blob([bytes]), bytes, format: "png" })).toBeUndefined()
      const plain = make.png()
      expect(
        await readWhole({ file: new Blob([plain]), bytes: plain, format: "png" }),
      ).toBeDefined()
    })
  })
})
