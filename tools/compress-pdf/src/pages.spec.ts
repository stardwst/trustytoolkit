import { PDFName, StandardFonts } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { open } from "./document.ts"
import { pdf } from "./fixtures.ts"
import { keeps, outline } from "./pages.ts"

/** Two pages that each draw text, the second of which can be changed. */
const letter = (change: "nothing" | "contents" | "font" | "page" = "nothing") =>
  pdf(async (doc, first) => {
    const font = await doc.embedFont(StandardFonts.Helvetica)
    first.drawText("Hello", { font })
    if (change === "page") return
    const second = doc.addPage()
    second.drawText("Total: 42", { font })
    if (change === "contents") second.node.delete(PDFName.of("Contents"))
    if (change === "font") second.node.Resources()?.delete(PDFName.of("Font"))
  })

describe("keeps", () => {
  const before = async () => outline(open(await letter()))

  context("when each page has what it had", () => {
    it("says so", async () => {
      expect(keeps(open(await letter()), await before())).toBe(true)
    })
  })

  context("when a result lost something", () => {
    it("notices a page, its contents or one of its fonts", async () => {
      for (const change of ["page", "contents", "font"] as const) {
        // oxlint-disable-next-line no-await-in-loop
        expect(keeps(open(await letter(change)), await before())).toBe(false)
      }
    })
  })
})
