import { PDFDocument } from "@cantoo/pdf-lib"
import { describe, expect, it } from "@trustytoolkit/utils/test"

import { withoutThumbnails } from "./metadata.ts"

describe("the description of a document", () => {
  it("is read once, however many files are made of the document", async () => {
    const { context } = await PDFDocument.create()
    const source = context.flateStream("<xmp:Thumbnails>picture</xmp:Thumbnails><title/>", {
      Subtype: "XML",
    })
    const first = withoutThumbnails(source)
    expect(first).not.toBe(source)
    expect(withoutThumbnails(source)).toBe(first)
  })
})
