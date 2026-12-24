/** Which of a digit's five bars, or gaps, are wide. */
const wides = "00110 10001 01001 11000 00101 10100 01100 00011 10010 01010".split(" ")

const draw = (bit: string, wide: string | undefined): string => (wide === "1" ? bit.repeat(3) : bit)

/** Two digits share five bars and five gaps: the first has the bars, and the second the gaps. */
const pair = ([first, second]: string): string =>
  Array.from({ length: 5 }, (_, index) => {
    const bar = draw("1", wides[Number(first)]?.[index])
    return bar + draw("0", wides[Number(second)]?.[index])
  }).join("")

export const itf = (digits: string): string =>
  `1010${(digits.match(/../g) ?? []).map(pair).join("")}11101`
