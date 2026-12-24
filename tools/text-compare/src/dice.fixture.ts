/** Numbers that look random, and are the same in every run. */
export const dice = (seed: number) => {
  let state = seed
  return (sides: number): number => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0
    return (state >>> 8) % sides
  }
}

/** Two texts made of such pieces, where the second is mostly the first with some changes. */
export const twoTexts = (
  seed: number,
  pieces: readonly string[],
  ends: readonly string[],
): [string, string] => {
  const roll = dice(seed)
  const pick = (all: readonly string[]) => all[roll(all.length)] ?? ""
  const some = pieces.slice(0, 2 + roll(pieces.length - 1))
  const line = () => pick(some) + (roll(4) === 0 ? pick(pieces) : "") + pick(ends)
  const lines = Array.from({ length: roll(30) }, line)
  const changed = lines.flatMap((old) => {
    const chance = roll(12)
    return chance === 0 ? [] : chance === 1 ? [line()] : chance === 2 ? [old, line()] : [old]
  })
  const isOther = roll(5) === 0
  return [
    lines.join(""),
    isOther ? Array.from({ length: roll(20) }, line).join("") : changed.join(""),
  ]
}
