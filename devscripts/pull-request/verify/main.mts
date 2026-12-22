import { attributionErrors, opener } from "./attribution.mts"
import { pullRequestCommits } from "./commits.mts"
import { requiredSections, verifyPullRequest } from "./verify.mts"

const report = (title: string, messages: string[]): void => {
  for (const message of messages) console.error(`::error title=${title}::${message}`)
}

export const main = (env: Record<string, string | undefined>): number => {
  const title = env.PR_TITLE ?? ""
  const body = env.PR_BODY ?? ""
  const { titleErrors, descriptionErrors } = verifyPullRequest(
    title,
    body,
    requiredSections(env.PR_AUTHOR ?? ""),
  )
  const attribution = attributionErrors([
    { label: opener, text: `Co-authored-by: ${env.PR_AUTHOR ?? ""}` },
    { label: "The pull request title", text: title },
    { label: "The pull request description", text: body },
    ...pullRequestCommits(env),
  ])

  report("Invalid pull request title", titleErrors)
  report("Missing pull request section", descriptionErrors)
  report("AI attribution", attribution)
  return titleErrors.length + descriptionErrors.length + attribution.length > 0 ? 1 : 0
}

if (import.meta.main) {
  try {
    process.exitCode = main(process.env)
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  }
}
