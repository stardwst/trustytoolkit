import { plainDigits } from "./digits.ts"
import { describe, expect, it } from "./test.ts"

describe("plainDigits", () => {
  it.each([
    ["٠١٢٣٤٥٦٧٨٩", "0123456789"],
    ["۱۲۰۰", "1200"],
    ["१२", "12"],
    ["১২", "12"],
    ["１２０ px", "120 px"],
    ["1,5 ²", "1,5 ²"],
  ])("reads %j as %j", (text, plain) => {
    expect(plainDigits(text)).toBe(plain)
  })
})
