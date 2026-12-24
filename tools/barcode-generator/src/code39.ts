export const letters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%"

/** Which of the nine bars and gaps of each letter are wide, as bits. */
const wides = [
  0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049, 0x148, 0x019,
  0x118, 0x058, 0x00d, 0x10c, 0x04c, 0x01c, 0x103, 0x043, 0x142, 0x013, 0x112, 0x052, 0x007, 0x106,
  0x046, 0x016, 0x181, 0x0c1, 0x1c0, 0x091, 0x190, 0x0d0, 0x085, 0x184, 0x0c4, 0x0a8, 0x0a2, 0x08a,
  0x02a,
]

/** Stands at both ends. */
const edge = 0x094

const draw = (wide: number): string =>
  Array.from({ length: 9 }, (_, index) => {
    const bit = index % 2 === 0 ? "1" : "0"
    return ((wide >> (8 - index)) & 1) === 1 ? bit.repeat(3) : bit
  }).join("")

export const code39 = (text: string): string =>
  [edge, ...Array.from(text, (letter) => wides[letters.indexOf(letter)] ?? 0), edge]
    .map(draw)
    .join("0")
