export type Weighed = { size: number }

type Range<Result> = {
  /** Known to fit, with what it gave. */
  low: number
  best: Result
  /** Known not to fit. */
  high: number
  /** How large the result was for `high`. */
  over: number
  limit: number
}

/** Close enough to the limit to stop: trying on would cost time and change nothing one can see. */
const enough = 0.93

/**
 * Finds a value between `low` and `high` whose result just fits the limit, in a few tries, as each
 * one means writing the whole picture. The size grows with the value, roughly as a power of it.
 */
export const fit = async <Result extends Weighed>(
  { low, best, high, over, limit }: Range<Result>,
  attempt: (value: number) => Promise<Result>,
  tries = 5,
): Promise<Result> => {
  if (tries === 0 || best.size >= limit * enough || high / low < 1.02) return best
  const power = Math.log(over / best.size) / Math.log(high / low)
  const guess = low * (limit / best.size) ** (1 / power) * 0.99
  // A guess right at either end would teach nothing.
  const margin = (high - low) * 0.1
  const value = Math.min(high - margin, Math.max(low + margin, guess || (low + high) / 2))
  const result = await attempt(value)
  return result.size <= limit
    ? fit({ low: value, best: result, high, over, limit }, attempt, tries - 1)
    : fit({ low, best, high: value, over: result.size, limit }, attempt, tries - 1)
}
