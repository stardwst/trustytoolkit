import type { Block } from "./hunks.ts"

/** How many lines before and after a change help to find its place. */
const around = 3

/** Changes with so few lines between them go together, as the lines around them would overlap. */
const near = ({ to }: Block, { from }: Block): boolean => from - to <= 2 * around

const groupsOf = (blocks: readonly Block[]): Block[][] => {
  const groups: Block[][] = []
  for (const block of blocks) {
    const group = groups.at(-1)
    const last = group?.at(-1)
    if (group && last && near(last, block)) group.push(block)
    else groups.push([block])
  }
  return groups
}

/** An empty range is named by the line before it. */
const rangeOf = (from: number, count: number): string => {
  const first = count === 0 ? from : from + 1
  return count === 1 ? String(first) : `${first},${count}`
}

const signed = (sign: string, line: string): string =>
  line.endsWith("\n") ? sign + line : `${sign}${line}\n\\ No newline at end of file\n`

const escapes: Record<string, string> = { "\t": "\\t", "\n": "\\n", "\r": "\\r" }

/** Names with a quote, a backslash or a control character are quoted, as Git does it. */
const nameOf = (path: string): string => {
  if (!/["\\\p{Cc}]/u.test(path)) return path
  const quoted = path.replace(
    /["\\\p{Cc}]/gu,
    (sign) =>
      escapes[sign] ??
      (/["\\]/.test(sign)
        ? `\\${sign}`
        : [...new TextEncoder().encode(sign)]
            .map((byte) => `\\${byte.toString(8).padStart(3, "0")}`)
            .join("")),
  )
  return `"${quoted}"`
}

/** The tab ends a name with a space in it. */
const heading = (sign: string, path: string): string =>
  `${sign} ${nameOf(path)}${path.includes(" ") ? "\t" : ""}\n`

/**
 * What turns the first text into the second, in the unified format that `patch` and `git apply` read.
 * Both sides have the first file's name, as that is the one that it is applied to. The first line is
 * Git's own: without it, Git would delete a file that ends up empty.
 */
export const patchOf = (
  name: string,
  first: readonly string[],
  second: readonly string[],
  blocks: readonly Block[],
): string[] => {
  if (blocks.length === 0) return []
  const parts = [
    `diff --git ${nameOf(`a/${name}`)} ${nameOf(`b/${name}`)}\n`,
    heading("---", `a/${name}`),
    heading("+++", `b/${name}`),
  ]
  for (const group of groupsOf(blocks)) {
    const [head, tail] = [group[0], group.at(-1)]
    if (head === undefined || tail === undefined) continue
    const lead = Math.min(around, head.from)
    const from = head.from - lead
    const to = Math.min(tail.to + around, first.length)
    const start = head.start - lead
    const end = tail.end + (to - tail.to)
    parts.push(`@@ -${rangeOf(from, to - from)} +${rangeOf(start, end - start)} @@\n`)
    let at = from
    for (const block of group) {
      for (const line of first.slice(at, block.from)) parts.push(signed(" ", line))
      for (const line of first.slice(block.from, block.to)) parts.push(signed("-", line))
      for (const line of second.slice(block.start, block.end)) parts.push(signed("+", line))
      at = block.to
    }
    for (const line of first.slice(at, to)) parts.push(signed(" ", line))
  }
  return parts
}
