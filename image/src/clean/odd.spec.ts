import { describe, expect, it } from "@trustytoolkit/utils/test"

import { isIn } from "./fixtures.ts"
import {
  oddCompany,
  oddExifs,
  oddHidden,
  oddParts,
  oddPngs,
  oddPrints,
  oddProfiles,
  oddTurns,
  oddWebps,
  unclear,
} from "./odd.ts"
import { cleanPhoto } from "./photo.ts"

/**
 * What is left of a value that only some browsers go by: as much as it takes for each to show the
 * picture as before. `app/e2e/looks.e2e.ts` checks that they do.
 */
describe("a picture that browsers may not agree on", () => {
  it.each([...oddPngs, ...oddHidden, ...oddTurns, ...oddWebps])(
    "with %s",
    async (_, before, after) => {
      const { bytes } = await cleanPhoto(before)
      expect(bytes).toEqual(after)
      const again = await cleanPhoto(bytes)
      expect(again.removed).toEqual([])
      expect(again.bytes).toEqual(bytes)
      expect(isIn(bytes, "Zq7")).toBe(false)
    },
  )

  it.each(oddExifs)("with EXIF that has %s", async (_, before, alike) => {
    const { bytes } = await cleanPhoto(before)
    const { bytes: same, removed } = await cleanPhoto(alike)
    expect(bytes).toEqual(same)
    // The tables of this JPG are written in another order, but nothing is taken out of its EXIF.
    expect(removed.filter(({ kind }) => kind === "exif")).toEqual([])
    expect((await cleanPhoto(bytes)).removed).toEqual([])
  })

  it.each(oddProfiles)("with a color profile that has %s", async (_, before, alike) => {
    const { bytes, removed } = await cleanPhoto(before)
    expect(removed).not.toEqual([])
    expect(bytes).toEqual((await cleanPhoto(alike)).bytes)
    expect(isIn(bytes, "Zq7")).toBe(false)
    expect((await cleanPhoto(bytes)).removed).toEqual([])
  })

  it.each([
    ...oddCompany.map(
      ([what, before, alike]) => [`a PNG's color profile and ${what}`, before, alike] as const,
    ),
    ...oddPrints.map(([what, before, alike]) => [what, before, alike] as const),
    ...oddParts.map(
      ([what, before, alike]) => [`a JPG's color profile ${what}`, before, alike] as const,
    ),
  ])("with %s", async (_, before, alike) => {
    const { bytes } = await cleanPhoto(before)
    expect(bytes).toEqual((await cleanPhoto(alike)).bytes)
    expect(isIn(bytes, "Zq7")).toBe(false)
    const again = await cleanPhoto(bytes)
    expect(again.removed).toEqual([])
    expect(again.bytes).toEqual(bytes)
  })

  it.each(unclear)("is refused if it is %s", async (_, bytes) => {
    await expect(cleanPhoto(bytes)).rejects.toThrow("damaged")
  })

  it("isn't made one that they do agree on", async () => {
    const whole = await Promise.all(
      oddProfiles.slice(0, 8).map(async ([, before]) => (await cleanPhoto(before)).bytes),
    )
    expect(new Set(whole.map((bytes) => Buffer.from(bytes).toString("hex"))).size).toBe(8)
  })
})
