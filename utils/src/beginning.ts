/** More than this is slow in a text area, above all with many lines, and nobody reads it there. */
const shown = { letters: 200_000, lines: 5000 }

/** Where the first lines end, or the text if it has no more. */
const endOfLines = (text: string): number => {
  let at = -1
  for (let line = 0; line < shown.lines; line += 1) {
    at = text.indexOf("\n", at + 1)
    if (at === -1) return text.length
  }
  return at
}

/** The beginning of a long text, or all of a short one, to show in a text area. */
export const beginningOf = (chunks: readonly string[]): string => {
  let text = ""
  for (const chunk of chunks) {
    text += chunk
    if (text.length > shown.letters) break
  }
  const end = endOfLines(text)
  if (end <= shown.letters) return text.slice(0, end)
  const line = text.lastIndexOf("\n", shown.letters)
  // A line can be very long, such as one with a picture. It ends anywhere then, but not inside of a
  // character.
  return line > shown.letters / 2
    ? text.slice(0, line)
    : text.slice(0, shown.letters).replace(/[\uD800-\uDBFF]$/, "")
}
