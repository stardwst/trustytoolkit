/**
 * What a number of bits is enough for. Against a login page, guesses are few. Once a site's list of
 * passwords leaks, somebody can try as fast as their machines go. For a list that is badly protected,
 * with MD5, one RTX 4090 tries 164 billion a second, so a computer with eight of them does 2^40:
 * https://gist.github.com/Chick3nman/32e662a5bb63bc4f51b847bb422222fd
 *
 * That finds one in 2^60 within a week. With 128 such computers, 2^75 takes about four years.
 */
export type Strength = "weak" | "fair" | "strong" | "ample"

export const strengthOf = (bits: number): Strength => {
  if (bits < 50) return "weak"
  if (bits < 75) return "fair"
  return bits < 128 ? "strong" : "ample"
}
