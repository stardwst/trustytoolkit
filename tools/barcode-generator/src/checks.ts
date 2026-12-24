import { plainDigits } from "@trustytoolkit/utils/digits"

/** A text without the signs that nobody sees, which come along when it is copied. */
export const visible = (typed: string): string => typed.replaceAll(/\p{Cf}/gu, "")

/** A number as it is printed or copied, without the spaces and hyphens in it, and in the digits 0 to 9. */
export const bare = (typed: string): string =>
  plainDigits(visible(typed).replaceAll(/[\s\p{Dash}]/gu, ""))

/** The last digit of an EAN, UPC or ITF-14 number, worked out from all the others. */
export const checkDigit = (digits: string): number => {
  const sum = [...digits]
    .toReversed()
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10
}

export const isWhole = (digits: string): boolean =>
  Number(digits.at(-1)) === checkDigit(digits.slice(0, -1))
