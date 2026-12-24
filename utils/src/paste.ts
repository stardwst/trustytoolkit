/** Chromium gets slow with more in a text area: with one long line, and much sooner with many lines. */
const roomy = { letters: 1_000_000, lines: 10_000 }

export const isLong = (text: string, most: number = roomy.lines): boolean => {
  if (text.length > roomy.letters) return true
  let lines = 1
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) {
    lines += 1
    if (lines > most) return true
  }
  return false
}

type Area = Pick<HTMLTextAreaElement, "value" | "selectionStart" | "selectionEnd">

/** All that a text area would have after a paste. Space alone doesn't count, as nobody sees it. */
export const joinedWith = ({ value, selectionStart, selectionEnd }: Area, pasted: string): string =>
  value.trim() === "" ? pasted : value.slice(0, selectionStart) + pasted + value.slice(selectionEnd)
