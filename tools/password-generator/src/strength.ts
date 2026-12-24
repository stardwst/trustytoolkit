/**
 * What a number of bits is enough for. Against a login page, guesses are few. Once a site's list of
 * passwords leaks, somebody can try as fast as their machines go, about 2^40 times a second with
 * many of them and a list that is badly protected. 2^80 then takes 35,000 years, and 2^60 only 12 days.
 */
export type Strength = "weak" | "fair" | "strong" | "ample"

export const strengthOf = (bits: number): Strength => {
  if (bits < 50) return "weak"
  if (bits < 75) return "fair"
  return bits < 128 ? "strong" : "ample"
}
