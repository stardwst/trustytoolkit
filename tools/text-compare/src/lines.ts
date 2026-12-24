/** The lines of a text, each with the line break that ends it. The last one may have none. */
export const linesOf = (text: string): string[] => {
  const lines: string[] = []
  let start = 0
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", start)) {
    lines.push(text.slice(start, at + 1))
    start = at + 1
  }
  if (start < text.length) lines.push(text.slice(start))
  return lines
}

/** Counts without making a list, as the text may be too long for one. */
export const countLines = (text: string): number => {
  let count = text === "" || text.endsWith("\n") ? 0 : 1
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) count += 1
  return count
}

export type End = "\n" | "\r\n" | ""

export const endOf = (line: string): End =>
  line.endsWith("\r\n") ? "\r\n" : line.endsWith("\n") ? "\n" : ""

export const contentOf = (line: string): string => line.slice(0, line.length - endOf(line).length)

/** How a text ends its lines. Both numbers are above zero if it mixes them. */
export type Ends = { crlf: number; lf: number }

export const endsOf = (lines: readonly string[]): Ends => {
  let [crlf, lf] = [0, 0]
  for (const line of lines) {
    const end = endOf(line)
    if (end === "\r\n") crlf += 1
    else if (end === "\n") lf += 1
  }
  return { crlf, lf }
}
