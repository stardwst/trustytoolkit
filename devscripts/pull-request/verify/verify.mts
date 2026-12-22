const titleTypes = new Set([
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "poc",
  "refactor",
  "revert",
  "style",
  "test",
])

export type Verification = {
  descriptionErrors: string[]
  titleErrors: string[]
}

const descriptionSections = ["What", "Why", "Impact"]

export const requiredSections = (author: string): string[] =>
  author === "dependabot[bot]" ? [] : descriptionSections

export const verifyTitle = (title: string): string[] => {
  const header = /^([\w-]+)(?:\((.*)\))?(!)?:\s*(.+)$/.exec(title)

  return !header || !titleTypes.has(header[1] ?? "")
    ? ["Use type(optional-scope): concise imperative summary."]
    : []
}

/** Each `##` section's text, without the template's comments. */
const sectionsOf = (body: string): Map<string, string> =>
  new Map(
    body
      .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
      .split(/^##[ \t]+/m)
      .slice(1)
      .map((section) => {
        const [heading = "", ...lines] = section.split(/\r?\n/)
        return [heading.trim(), lines.join("\n").trim()]
      }),
  )

export const verifyDescription = (body: string, sections: string[]): string[] => {
  const written = sectionsOf(body)
  return sections.flatMap((section) => {
    const text = written.get(section)
    if (text === undefined) return [`Add a ## ${section} heading.`]
    return text === "" ? [`Write something under ## ${section}.`] : []
  })
}

export const verifyPullRequest = (
  title: string,
  body: string,
  sections = descriptionSections,
): Verification => {
  return {
    descriptionErrors: verifyDescription(body, sections),
    titleErrors: verifyTitle(title),
  }
}
