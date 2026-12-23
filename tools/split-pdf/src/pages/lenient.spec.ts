import { PDFContext } from "@cantoo/pdf-lib"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { readLeniently } from "./lenient.ts"
import { mendParser } from "./parser.ts"

mendParser()

const read = (text: string) => readLeniently(new TextEncoder().encode(text), PDFContext.create())

/** What was read, as it would be written, without the line breaks. */
const written = (text: string): string | undefined => {
  const object = read(text)
  if (object === undefined) return undefined
  const bytes = new Uint8Array(object.sizeInBytes())
  object.copyBytesInto(bytes, 0)
  return new TextDecoder().decode(bytes).replace(/\s+/g, " ")
}

describe("reading an object with a flaw", () => {
  it.each([
    ["a word", "<</X foo/A[1 bar 2]>>", "<< /X null /A [ 1 null 2 ] >>"],
    ["one in a dictionary in another", "<</A<</X foo /B 1>>>>", "<< /A << /X null /B 1 >> >>"],
  ])("takes %s for nothing, as readers do", (_, text, expected) => {
    expect(written(text)).toBe(expected)
  })

  // Readers don't agree on what any of these is worth.
  it.each([
    ["a number with two signs", "<</X --5/Rect[1 2 3 4]>>", "<< /X --5 /Rect [ 1 2 3 4 ] >>"],
    ["a sign inside a number", "<</X[1 12-34 2]/A foo>>", "<< /X [ 1 12-34 2 ] /A null >>"],
    ["a dot without digits", "<</X . /A foo>>", "<< /X . /A null >>"],
    ["a second dot in a number", "<</X 1.2.3/A foo>>", "<< /X 1.2.3 /A null >>"],
    [
      "a number that is too long",
      `<</X ${"9".repeat(400)}/A foo>>`,
      `<< /X ${"9".repeat(400)} /A null >>`,
    ],
    ["letters in a number", "<</X 1e3/A 1>>", "<< /X 1e3 /A 1 >>"],
  ])("leaves %s as it is", (_, text, expected) => {
    expect(written(text)).toBe(expected)
  })

  it.each([
    ["the rest of a name with a space", "<</Font/Arial MS/A 1>>", "<< /Font /Arial /A 1 >>"],
    ["an end without a beginning", "<</A 1 ) ] /B 2 }>>", "<< /A 1 /B 2 >>"],
  ])("passes over %s", (_, text, expected) => {
    expect(written(text)).toBe(expected)
  })

  it("takes a name without a value for one that says nothing", () => {
    expect(written("<</A 1/X>>")).toBe("<< /A 1 /X null >>")
  })

  context("when nothing says where a part of it ends", () => {
    it.each(["<</X[1 2>>", "<</X(one>>", "<</A 1", "<</A 1>", "[1 2", "<<", ""])(
      "doesn't guess: %s",
      (text) => {
        expect(read(text)).toBeUndefined()
      },
    )
  })
})
