/** The widths of bars and gaps in turn, for each of the 103 values, three starts and the end. */
const widths = `
  212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132
  122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212
  322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311
  112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321
  331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214
  112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212
  124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113
  411311 113141 114131 311141 411131 211412 211214 211232 2331112`
  .trim()
  .split(/\s+/)

/** `text` has a letter for each value, and `pairs` two digits. */
type Set = "text" | "pairs"

const start = { text: 104, pairs: 105 }
/** What changes to the other set. */
const change = { text: 100, pairs: 99 }
const stop = 106

const isPair = (text: string, index: number): boolean => /^\d\d$/.test(text.slice(index, index + 2))

/**
 * How many values each set needs for the rest of a text, from every place in it. Goes from the end
 * to the beginning, so that each step only adds to what is known.
 */
const costsOf = (text: string): Record<Set, number>[] => {
  const costs = [{ text: 0, pairs: 0 }]
  for (let index = text.length - 1; index >= 0; index -= 1) {
    const letter = 1 + (costs[0]?.text ?? 0)
    const pair = isPair(text, index) ? 1 + (costs[1]?.pairs ?? 0) : Number.POSITIVE_INFINITY
    costs.unshift({ text: Math.min(letter, 1 + pair), pairs: Math.min(pair, 1 + letter) })
  }
  return costs
}

/** The values that a scanner sees, from the start to the checksum, as few as there can be. */
export const valuesOf = (text: string): number[] => {
  const costs = costsOf(text)
  const cheaper = (index: number, set: Set): Set => {
    const other = set === "text" ? "pairs" : "text"
    return (costs[index]?.[other] ?? 0) < (costs[index]?.[set] ?? 0) ? other : set
  }
  let set = cheaper(0, "text")
  const values: number[] = [start[set]]
  for (let index = 0; index < text.length; index += set === "pairs" ? 2 : 1) {
    const next = cheaper(index, set)
    if (next !== set) values.push(change[next])
    set = next
    values.push(
      set === "pairs" ? Number(text.slice(index, index + 2)) : text.charCodeAt(index) - 32,
    )
  }
  const sum = values.reduce((total, value, index) => total + value * Math.max(1, index), 0)
  return [...values, sum % 103]
}

/** Letters without accents, digits and signs: everything from a space to `~`. */
export const code128 = (text: string): string => {
  const steps = [...valuesOf(text), stop].map((value) => widths[value]).join("")
  // All have six widths but the end, so a bar always follows a gap.
  return Array.from(steps, (width, index) =>
    (index % 2 === 0 ? "1" : "0").repeat(Number(width)),
  ).join("")
}
