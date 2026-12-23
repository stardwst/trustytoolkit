import { execFileSync } from "node:child_process"

import { site } from "./site.ts"

/** Where the source is of the site that a build makes, and its commit if that is certain. */
export type Source = { url: string; commit?: string }

const git = (folder: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

/** The commit that a folder has checked out, unless something in the repository differs from it. */
export const commitIn = (folder: string): string | undefined => {
  try {
    if (git(folder, "status", "--porcelain") !== "") return undefined
    return git(folder, "rev-parse", "HEAD").trim()
  } catch {
    // There is no git, no repository or no commit yet.
    return undefined
  }
}

type Env = Record<string, string | undefined>

/** AGPL-3.0 asks for the source of the version that runs, so this links to its commit. */
export const sourceOf = (env: Env, folder: string): Source => {
  // Cloudflare's builds and GitHub Actions say what they check out. turbo.json lets these through.
  const commit = env["WORKERS_CI_COMMIT_SHA"] || env["GITHUB_SHA"] || commitIn(folder)
  return commit === undefined
    ? { url: site.repository }
    : { url: `${site.repository}/tree/${commit}`, commit }
}

export const source = sourceOf(process.env, process.cwd())
