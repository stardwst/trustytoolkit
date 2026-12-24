/** Three ways to write a part of the text, from the most to the least compact. */
export type Mode = "digits" | "capitals" | "bytes"

export type Segment = { mode: Mode; text: string }

const modes = ["digits", "capitals", "bytes"] as const

/** What the capitals mode has, in the order of their numbers. */
const capitals = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"

const indicators: Record<Mode, number> = { digits: 1, capitals: 2, bytes: 4 }

/** The bits for a segment's length, which grow with the code. */
const lengths: Record<Mode, readonly [number, number, number]> = {
  digits: [10, 12, 14],
  capitals: [9, 11, 13],
  bytes: [8, 16, 16],
}

/** The versions between which the length of a header stays the same. */
export const ranges = [
  { from: 1, to: 9 },
  { from: 10, to: 26 },
  { from: 27, to: 40 },
] as const

export type Range = 0 | 1 | 2

const encoder = new TextEncoder()

const byteCount = (letter: string): number => {
  const code = letter.codePointAt(0) ?? 0
  if (code < 0x80) return 1
  if (code < 0x800) return 2
  return code < 0x10000 ? 3 : 4
}

/** What a letter takes, in sixths of a bit, so that three digits in ten bits stay whole numbers. */
const costOf = (letter: string, mode: Mode): number => {
  if (mode === "bytes") return byteCount(letter) * 48
  if (mode === "capitals") return capitals.includes(letter) ? 33 : Number.POSITIVE_INFINITY
  return letter >= "0" && letter <= "9" ? 20 : Number.POSITIVE_INFINITY
}

const headerOf = (mode: Mode, range: Range): number => 4 + lengths[mode][range]

const whole = (cost: number): number => Math.ceil(cost / 6) * 6

/**
 * Splits text so that it takes the fewest bits: for each letter and each mode, the cheapest way to
 * have written everything up to there.
 */
export const segment = (text: string, range: Range): Segment[] => {
  const letters = Array.from(text)
  const steps: Uint8Array[] = []
  let costs = modes.map((mode) => headerOf(mode, range) * 6)

  for (const letter of letters) {
    const step = new Uint8Array(modes.length)
    const written = modes.map((mode, index) => (costs[index] ?? 0) + costOf(letter, mode))
    // Another mode can begin after this letter, for the price of its header.
    costs = modes.map((mode, to) => {
      let best = written[to] ?? Number.POSITIVE_INFINITY
      step[to] = to
      written.forEach((cost, from) => {
        const switched = whole(cost) + headerOf(mode, range) * 6
        if (switched < best) {
          best = switched
          step[to] = from
        }
      })
      return best
    })
    steps.push(step)
  }

  // Back from the cheapest end. `step` says which mode wrote the letter before the current one.
  let mode = costs.indexOf(Math.min(...costs))
  const chosen = steps.map(() => 0)
  for (let index = letters.length - 1; index >= 0; index -= 1) {
    mode = steps[index]?.[mode] ?? 0
    chosen[index] = mode
  }

  const segments: { mode: Mode; letters: string[] }[] = []
  letters.forEach((letter, index) => {
    const name = modes[chosen[index] ?? 2] ?? "bytes"
    const last = segments.at(-1)
    if (last?.mode === name) last.letters.push(letter)
    else segments.push({ mode: name, letters: [letter] })
  })
  return segments.map(({ mode: name, letters: own }) => ({ mode: name, text: own.join("") }))
}

/** A number and how many bits to write it in. */
export type Bits = readonly [value: number, length: number]

const contentOf = ({ mode, text }: Segment): Bits[] => {
  if (mode === "bytes") return Array.from(encoder.encode(text), (byte) => [byte, 8] as const)
  if (mode === "digits") {
    return (text.match(/\d{1,3}/g) ?? []).map((part) => [Number(part), part.length * 3 + 1])
  }
  return (text.match(/[^]{1,2}/g) ?? []).map((pair) => {
    const [first = 0, second] = Array.from(pair, (letter) => capitals.indexOf(letter))
    return second === undefined ? [first, 6] : [first * 45 + second, 11]
  })
}

/** Everything that is written for the segments: each one's mode, length and content. */
export const bitsOf = (segments: readonly Segment[], range: Range): Bits[] =>
  segments.flatMap((part): Bits[] => {
    const content = contentOf(part)
    const length = part.mode === "bytes" ? content.length : part.text.length
    return [[indicators[part.mode], 4], [length, lengths[part.mode][range]], ...content]
  })

export const count = (bits: readonly Bits[]): number =>
  bits.reduce((sum, [, length]) => sum + length, 0)
