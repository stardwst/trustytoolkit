import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import { afterEach, beforeEach } from "vitest"

import { sourceOf } from "./source.ts"

const repository = "https://github.com/stardwst/trustytoolkit"
const built = "a".repeat(40)

describe("sourceOf", () => {
  let folder = ""

  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Ann", "-c", "user.email=ann@example.com", ...args], {
      cwd: folder,
      encoding: "utf8",
    }).trim()

  const commit = () => {
    git("init", "--quiet")
    writeFileSync(join(folder, "site.txt"), "one")
    git("add", ".")
    git("-c", "commit.gpgsign=false", "commit", "--quiet", "--no-verify", "--message", "one")
    return git("rev-parse", "HEAD")
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "source-"))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true })
  })

  context("when the environment names the commit", () => {
    it.each(["WORKERS_CI_COMMIT_SHA", "GITHUB_SHA"])("links to the one in %s", (name) => {
      commit()
      expect(sourceOf({ [name]: built }, folder)).toEqual({
        url: `${repository}/tree/${built}`,
        commit: built,
      })
    })
  })

  context("when only git knows the commit", () => {
    it("links to it", () => {
      const head = commit()
      expect(sourceOf({}, folder)).toEqual({ url: `${repository}/tree/${head}`, commit: head })
    })

    it("links to the repository if a file has changed since, or is new", () => {
      commit()
      writeFileSync(join(folder, "site.txt"), "two")
      expect(sourceOf({}, folder)).toEqual({ url: repository })
      git("checkout", "--quiet", "site.txt")
      writeFileSync(join(folder, "new.txt"), "new")
      expect(sourceOf({}, folder)).toEqual({ url: repository })
    })
  })

  context("when there is no commit", () => {
    it("links to the repository", () => {
      expect(sourceOf({}, folder)).toEqual({ url: repository })
      git("init", "--quiet")
      expect(sourceOf({}, folder)).toEqual({ url: repository })
    })
  })
})
