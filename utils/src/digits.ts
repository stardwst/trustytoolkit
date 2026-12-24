/** The zeros of digits that people type instead of ours. The other nine follow each. */
const zeros = [
  0x0660, // Arabic
  0x06f0, // Persian and Urdu
  0x0966, // Hindi
  0x09e6, // Bengali
  0xff10, // As wide as a Chinese or Japanese letter
]

/** The same text with the digits 0 to 9, as `Number` only knows those. */
export const plainDigits = (text: string): string =>
  text.replaceAll(/\p{Nd}/gu, (digit) => {
    const code = digit.codePointAt(0) ?? 0
    const zero = zeros.find((first) => code >= first && code < first + 10)
    return zero === undefined ? digit : String(code - zero)
  })
