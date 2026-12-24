/** A whole number from 0 up to, and without, `count`. Each is equally likely. */
export type Pick = (count: number) => number

const range = 2 ** 32

/**
 * From the device's source of randomness for cryptography. The last numbers of its range are drawn
 * again, as the first ones would otherwise come up more often after a division.
 */
export const pick: Pick = (count) => {
  if (!Number.isInteger(count) || count < 1 || count > range)
    throw new Error("Nothing to pick from.")
  const fair = range - (range % count)
  const drawn = new Uint32Array(1)
  let value = range
  while (value >= fair) [value = range] = crypto.getRandomValues(drawn)
  return value % count
}
