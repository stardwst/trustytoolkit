import { describe, expect, it } from "@trustytoolkit/utils/test"

import {
  addedDigit,
  betterType,
  hasEdges,
  isGs1,
  isLong,
  isUnfinished,
  printWidth,
} from "./advice.ts"
import { encode, type Type } from "./encode.ts"
import { layOut } from "./layout.ts"

const codeOf = (text: string, type: Type) => {
  const code = encode(text, type)
  if ("problem" in code) throw new Error(code.problem)
  return code
}

describe("betterType", () => {
  it("knows a product's number that was typed for another type", () => {
    expect(betterType("5901234123457", "code128")).toBe("ean13")
    // As an EAN-13, these twelve would get a thirteenth digit that nobody knows.
    expect(betterType("036000291452", "ean13")).toBe("upca")
    expect(betterType("154 0014 128876-3", "code39")).toBe("itf14")
  })

  it("stays quiet about any other number, and about the right type", () => {
    expect(betterType("5901234123456", "code128")).toBeUndefined()
    expect(betterType("5901234123457", "ean13")).toBeUndefined()
    expect(betterType("12345", "code128")).toBeUndefined()
    expect(betterType("", "code128")).toBeUndefined()
  })
})

describe("isUnfinished", () => {
  it("tells the start of a longer number from one that was typed for the wrong type", () => {
    // The start of the book number 9780201379624, which would also be a right UPC-A.
    expect(betterType("978020137962", "ean13")).toBe("upca")
    expect(isUnfinished("978020137962", "ean13")).toBe(true)
    expect(isUnfinished("5901234123457", "upca")).toBe(false)
    expect(isUnfinished("036000291452", "code128")).toBe(false)
  })
})

describe("isGs1", () => {
  it("knows the number of a box or pallet in brackets", () => {
    expect(isGs1("(01)09501101530003(17)261231", "code128")).toBe(true)
    expect(isGs1("(00)395011015300000011", "code128")).toBe(true)
    expect(isGs1("(1) Shelf", "code128")).toBe(false)
    expect(isGs1("Shelf (01)", "code128")).toBe(false)
  })
})

describe("addedDigit", () => {
  it("is the one that wasn't typed", () => {
    expect(addedDigit("5901 2341 2345", codeOf("590123412345", "ean13"))).toBe("7")
    expect(addedDigit("5901234123457", codeOf("5901234123457", "ean13"))).toBeUndefined()
    expect(addedDigit("A", codeOf("A", "code128"))).toBeUndefined()
  })
})

describe("hasEdges", () => {
  it("notices a space only where it goes into the code", () => {
    expect(hasEdges(" A1", "code128")).toBe(true)
    expect(hasEdges("A 1", "code128")).toBe(false)
    expect(hasEdges("\uFEFFA1", "code128")).toBe(false)
    expect(hasEdges(" 96385074", "ean8")).toBe(false)
  })
})

describe("the size in print", () => {
  it("is the least that shops and warehouses ask for, rounded up", () => {
    const width = (text: string, type: Type) => printWidth(layOut(codeOf(text, type), true), type)
    expect(width("5901234123457", "ean13")).toBe(3)
    expect(width("036000291452", "upca")).toBe(3)
    expect(width("96385074", "ean8")).toBe(2.2)
    expect(width("Order 1204", "code128")).toBe(3.9)
    expect(width("AB-12", "code39")).toBe(3.3)
    expect(width("15400141288763", "itf14")).toBe(7.5)
  })

  it("is too much for many scanners once a text is long", () => {
    const isTooLong = (text: string) => isLong(layOut(codeOf(text, "code128"), true), "code128")
    expect(isTooLong("Order 1204")).toBe(false)
    expect(isTooLong("A".repeat(40))).toBe(true)
  })
})
