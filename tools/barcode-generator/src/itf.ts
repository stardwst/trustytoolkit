/** Which of a digit's five bars, or gaps, are wide. */
const wides = "00110 10001 01001 11000 00101 10100 01100 00011 10010 01010".split(" ")

/**
 * In halves of a module, as wide bars and gaps are 2.5 modules. GS1 aims for that and takes 2.25 to 3, so
 * ink that spreads a little does no harm.
 */
const narrow = 2
const wide = 5

const draw = (bit: string, isWide: boolean): string => bit.repeat(isWide ? wide : narrow)

/** Two digits share five bars and five gaps: the first has the bars, and the second the gaps. */
const pair = ([first, second]: string): string =>
  Array.from({ length: 5 }, (_, index) => {
    const bar = draw("1", wides[Number(first)]?.[index] === "1")
    return bar + draw("0", wides[Number(second)]?.[index] === "1")
  }).join("")

const start = draw("1", false) + draw("0", false) + draw("1", false) + draw("0", false)
const stop = draw("1", true) + draw("0", false) + draw("1", false)

export const itf = (digits: string): string =>
  start + (digits.match(/../g) ?? []).map(pair).join("") + stop
