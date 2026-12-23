/** What a page's content does to the state that `q` saves and `Q` restores. */
export type Saves = {
  /** How many are saved and not restored by the end. */
  open: number
  /** Where each `Q` is that has nothing to restore. Readers pass over these. */
  stray: number[]
}

/** A comment, a name, a hex string, a bracket or a word. A literal string only starts here. */
const token =
  /%[^\r\n]*|\/[^\0\t\n\f\r ()<>[\]{}/%]*|<<|>>|<[^>]*>?|[()[\]{}>]|[^\0\t\n\f\r ()<>[\]{}/%]+/g

/** Where a string ends that opens just before `from`. It may have others within it. */
const afterString = (code: string, from: number): number => {
  let depth = 1
  let at = from
  while (at < code.length && depth > 0) {
    if (code[at] === "\\") at += 1
    else if (code[at] === "(") depth += 1
    else if (code[at] === ")") depth -= 1
    at += 1
  }
  return at
}

const imageEnds = [
  /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ()<>[\]{}/%]|$)/g,
  // Not every writer leaves a space before it.
  /EI(?=[\0\t\n\f\r ()<>[\]{}/%]|$)/g,
]

/** Where the data of an inline image ends. It is bytes of any kind, which may look like operators. */
const afterImage = (code: string, from: number): number => {
  for (const end of imageEnds) {
    end.lastIndex = from
    if (end.test(code)) return end.lastIndex
  }
  return code.length
}

/** Follows `q` and `Q` in order, apart from those in comments, strings and inline images. */
export const savesOf = (code: string): Saves => {
  const stray: number[] = []
  let open = 0
  const next = new RegExp(token)
  for (let found = next.exec(code); found !== null; found = next.exec(code)) {
    const [word] = found
    if (word === "q") open += 1
    else if (word === "Q" && open > 0) open -= 1
    else if (word === "Q") stray.push(found.index)
    else if (word === "(") next.lastIndex = afterString(code, next.lastIndex)
    else if (word === "ID") next.lastIndex = afterImage(code, next.lastIndex)
  }
  return { open, stray }
}
