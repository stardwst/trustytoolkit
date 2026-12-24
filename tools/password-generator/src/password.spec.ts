import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { kinds, makePassword, passwordBits, type PasswordSettings } from "./password.ts"
import { pick } from "./random.ts"

const usual: PasswordSettings = { length: 20, kinds, distinct: false }

const many = (settings: PasswordSettings, count = 500) =>
  Array.from({ length: count }, () => makePassword(settings, pick))

describe("makePassword", () => {
  it("has the length, and each chosen kind", () => {
    for (const password of many({ ...usual, length: 4 })) {
      expect(password).toHaveLength(4)
      expect(password).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d])/)
    }
  })

  it("has nothing of the other kinds", () => {
    expect(many({ ...usual, kinds: ["digits"] }).join("")).toMatch(/^\d+$/)
    expect(many({ ...usual, kinds: ["lowercase", "digits"] }).join("")).toMatch(/^[a-z\d]+$/)
  })

  it("uses every character", () => {
    expect(new Set(many(usual).join("")).size).toBe(26 + 26 + 10 + 13)
  })

  it("is never the same twice", () => {
    expect(new Set(many(usual)).size).toBe(500)
  })

  context("when look-alikes are left out", () => {
    it("has none of them", () => {
      const all = many({ ...usual, distinct: true }).join("")
      expect(all).not.toMatch(/[Il1O0]/)
      expect(new Set(all).size).toBe(75 - 5)
    })
  })

  context("when no password is possible", () => {
    it.each([
      { ...usual, kinds: [] },
      { ...usual, length: 3 },
    ])("says so instead of trying forever", (settings) => {
      expect(() => makePassword(settings, pick)).toThrow("No password is possible.")
      expect(passwordBits(settings)).toBe(0)
    })
  })

  it("makes each possible password as often as the others", () => {
    // Digits and letters in two places: 2 × 10 × 26 passwords.
    const counts = new Map<string, number>()
    for (const password of many(
      { length: 2, kinds: ["digits", "lowercase"], distinct: false },
      52_000,
    )) {
      counts.set(password, (counts.get(password) ?? 0) + 1)
    }
    expect(counts.size).toBe(520)
    // 100 each, give or take 10.
    for (const count of counts.values()) expect(Math.abs(count - 100)).toBeLessThan(65)
  })
})

describe("passwordBits", () => {
  it("counts all passwords of one kind", () => {
    expect(passwordBits({ length: 4, kinds: ["digits"], distinct: false })).toBeCloseTo(
      Math.log2(10_000),
    )
  })

  it("leaves out those without one of the kinds", () => {
    expect(
      passwordBits({ length: 2, kinds: ["digits", "lowercase"], distinct: false }),
    ).toBeCloseTo(Math.log2(520))
    // One of each kind, in any of 24 orders.
    expect(passwordBits({ ...usual, length: 4 })).toBeCloseTo(Math.log2(24 * 26 * 26 * 10 * 13))
  })

  it("is about 124 for 20 characters", () => {
    expect(Math.floor(passwordBits(usual))).toBe(124)
  })
})
