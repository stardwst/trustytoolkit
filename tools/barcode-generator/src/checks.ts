/** The last digit of an EAN, UPC or ITF-14 number, worked out from all the others. */
export const checkDigit = (digits: string): number => {
  const sum = [...digits]
    .toReversed()
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10
}

export const isWhole = (digits: string): boolean =>
  Number(digits.at(-1)) === checkDigit(digits.slice(0, -1))
