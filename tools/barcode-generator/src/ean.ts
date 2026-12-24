/** How each digit looks left of the middle, one sign for each module and 1 for a dark one. */
const odd = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(
  " ",
)

/** Right of the middle, dark and light are swapped. */
const right = odd.map((bits) => bits.replaceAll(/./g, (bit) => (bit === "0" ? "1" : "0")))

/** The other way to draw a digit on the left: the one on the right, backwards. */
const even = right.map((bits) => [...bits].toReversed().join(""))

/** An EAN-13 has no bars for its first digit. Which of the next six are `even` tells it. */
const parities = "000000 001011 001101 001110 010011 011001 011100 010101 010110 011010".split(" ")

const draw = (digits: string, looks: (index: number) => string[]): string =>
  Array.from(digits, (digit, index) => looks(index)[Number(digit)]).join("")

const join = (left: string, rest: string): string => `101${left}01010${rest}101`

/** Also draws a UPC-A, which is an EAN-13 that begins with 0. */
export const ean13 = (digits: string): string => {
  const parity = parities[Number(digits[0])] ?? ""
  const left = draw(digits.slice(1, 7), (index) => (parity[index] === "1" ? even : odd))
  return join(
    left,
    draw(digits.slice(7), () => right),
  )
}

export const ean8 = (digits: string): string =>
  join(
    draw(digits.slice(0, 4), () => odd),
    draw(digits.slice(4), () => right),
  )
