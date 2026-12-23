import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs"
import { dirname, join } from "node:path"

import { contents, vendored, type Contents, type Work } from "./contents.ts"
import { buildOnly, packages, unreported } from "./packages.ts"
import { fullTexts, fullTextsOf, isTextOf, licensesIn, terms, type FullText } from "./terms.ts"

/** What the page says about one work, or about several by the same people under the same terms. */
export type Notice = {
  names: string[]
  license: string
  copyright: string[]
  source: string
  /** Its license, unless that is only one of the full texts. */
  text?: string
  fullTexts: FullText[]
  parts: Notice[]
}

type Manifest = {
  version: string
  license?: string
  repository?: string | { url: string }
  dependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

const manifestIn = (folder: string): Manifest =>
  JSON.parse(readFileSync(join(folder, "package.json"), "utf8"))

/** Finds a package the way Node.js does for a file in `folder`. */
const find = (name: string, folder: string): string | undefined => {
  const found = join(folder, "node_modules", name)
  if (existsSync(join(found, "package.json"))) return realpathSync(found)
  return dirname(folder) === folder ? undefined : find(name, dirname(folder))
}

/** What to follow to find a package that ships. Others would lead to versions only they use. */
const followed = new Set([...packages, ...unreported, ...buildOnly])

const isOurs = (name: string): boolean => name.startsWith("@trustytoolkit/")

/** The folders of the packages that ship, by name. A package can be there in several versions. */
export const installedIn = (root: string): Map<string, Set<string>> => {
  const folders = new Map<string, Set<string>>()
  const queue = [
    join(root, "app"),
    ...readdirSync(join(root, "tools")).map((tool) => join(root, "tools", tool)),
  ].filter((folder) => existsSync(join(folder, "package.json")))
  // More are added while it runs.
  for (const folder of queue) {
    const { dependencies, optionalDependencies, peerDependencies } = manifestIn(folder)
    for (const name of Object.keys({
      ...dependencies,
      ...optionalDependencies,
      ...peerDependencies,
    })) {
      if (!followed.has(name) && !isOurs(name)) continue
      const found = find(name, folder)
      const known = folders.get(name) ?? new Set()
      if (found === undefined || known.has(found)) continue
      folders.set(name, known.add(found))
      queue.push(found)
    }
  }
  return folders
}

/** A repository's web address, from any of the ways npm lets a package write it. */
export const webAddress = (repository: Manifest["repository"]): string | undefined => {
  const url = typeof repository === "object" ? repository.url : repository
  const path = url?.match(/^(?:github:)?([\w.-]+\/[\w.-]+)$|github\.com[/:]([\w.-]+\/[\w.-]+)/)
  const name = path?.[1] ?? path?.[2]
  return name === undefined ? undefined : `https://github.com/${name.replace(/\.git$/, "")}`
}

/** Where somebody's name starts: "Copyright (c)", "(C) 1995", or "copyright 2001" in a sentence. */
const claim =
  /(?:copyright\s+(?:\(c\)|©|\[?\d{4})|(?:\(c\)|©)\s+\d{4}|copyright (?=.*all rights reserved)).*/i

/** What is left of a claim without its words and years is the name. */
const isNamed = (line: string): boolean =>
  /\p{L}/u.test(line.replace(/copyright|\(c\)|\bby\b/gi, ""))

/** The parts of a license that say whose work it is. Some licenses have one about themselves. */
export const copyrightIn = (text: string): string[] => {
  const lines = text.split("\n").map((line) => line.replace(/^[\s*%/]+/, "").trim())
  const claims = lines
    .flatMap((line, index) => {
      const [found] = claim.exec(line) ?? []
      if (found === undefined) return []
      // The name can be on the next line.
      return [isNamed(found) ? found : `${found} ${lines[index + 1] ?? ""}`.trim()]
    })
    .map((line) => line.replace(/ (?:or|and (?:is )?licensed.*)$|:$/, "").replace(/^c/, "C"))
    .filter((line) => !/Free Software Foundation|<year>|\[yyyy\]/.test(line))
  return [...new Set(claims)]
}

const tidy = (text: string): string => text.replaceAll("\r\n", "\n").trim()

const licenseFileIn = (folder: string): string | undefined =>
  readdirSync(folder).find((name) => /^(?:licen[cs]e|copying)(?:\.(?:md|txt))?$/i.test(name))

const textsFolder = "app/src/notices/texts"

const readerIn = (root: string) => (file: string, folder: string) =>
  tidy(
    readFileSync(
      file.startsWith("./") ? join(folder, file) : join(root, textsFolder, `${file}.txt`),
      "utf8",
    ),
  )

type Read = ReturnType<typeof readerIn>

/** Checks one notice for what it has to say. */
const complete = (notice: Notice): Notice => {
  const [name] = notice.names
  for (const license of licensesIn(notice.license)) {
    const known = terms[license]
    if (known === undefined) {
      throw new Error(
        `${name} is under ${license}. If AGPL-3.0-only allows that, add it to notices/terms.ts.`,
      )
    }
    const shown = known.full !== undefined || isTextOf(license, notice.text ?? "")
    if (!shown) throw new Error(`${name} has no text for ${license}.`)
  }
  if (notice.copyright.length === 0) throw new Error(`${name} doesn't say whose work it is.`)
  return notice
}

const noticeOf = (work: Work, folder: string, read: Read): Notice => {
  const { name, version, license, source, shared } = work
  const file = shared ?? work.text
  const text = file === undefined ? "" : read(file, folder)
  const notice = {
    names: [version === undefined ? name : `${name} ${version}`],
    license,
    copyright: work.copyright ?? copyrightIn(text),
    source,
    text: text || undefined,
    fullTexts: fullTextsOf(license),
    parts: [],
  }
  complete(notice)
  return shared === undefined
    ? notice
    : { ...notice, text: undefined, fullTexts: [shared, ...notice.fullTexts] }
}

/** Joins what a package says about itself with what `contents` knows about it. */
export const packageNotice = (
  name: string,
  folder: string,
  known: Contents | undefined,
  read: Read,
): Notice => {
  const manifest = manifestIn(folder)
  const { version } = manifest
  if (known !== undefined && known.reviewed !== version) {
    throw new Error(
      `${name} is ${version} now, and its contents were reviewed in ${known.reviewed}. ` +
        "Look at what is in it, and update notices/contents.ts.",
    )
  }
  const license = known?.license ?? manifest.license
  const source = known?.source ?? webAddress(manifest.repository)
  const file = licenseFileIn(folder)
  if (license === undefined) throw new Error(`${name} doesn't name its license.`)
  if (source === undefined) throw new Error(`${name} doesn't say where its source is.`)
  if (file === undefined) throw new Error(`${name} has no license file.`)
  // Vite goes on with what its server is made of. None of that reaches the browser.
  const [text = ""] = read(`./${file}`, folder).split("\n# Licenses of bundled dependencies")
  if (!licensesIn(license).some((part) => isTextOf(part, text))) {
    throw new Error(`${name} has a license file that doesn't say ${license}.`)
  }
  const onlyFull = licensesIn(license).every((part) => terms[part]?.full !== undefined)
  return complete({
    names: [`${name} ${version}`],
    license,
    copyright: known?.copyright ?? copyrightIn(text),
    source,
    text: onlyFull ? undefined : text,
    fullTexts: fullTextsOf(license),
    parts: (known?.works ?? []).map((work) => noticeOf(work, folder, read)),
  })
}

/** Joins the notices that differ only in the name. Families of packages share everything else. */
export const joined = (notices: Notice[]): Notice[] => {
  const groups = new Map<string, Notice>()
  for (const { names, ...rest } of notices) {
    const key = JSON.stringify(rest)
    groups.set(key, { ...rest, names: [...(groups.get(key)?.names ?? []), ...names] })
  }
  return [...groups.values()]
}

/** Everything that the page shows. Fails if something about a package is missing or new. */
export const gather = (root: string) => {
  const read = readerIn(root)
  const installed = installedIn(root)
  const ofPackages = [...packages, ...unreported].flatMap((name) => {
    const folders = installed.get(name)
    if (folders === undefined) throw new Error(`${name} has a notice, but isn't installed.`)
    return [...folders].map((folder) => packageNotice(name, folder, contents[name], read))
  })
  const ofFiles = Object.entries(vendored).map(([folder, work]) =>
    noticeOf(work, join(root, folder), read),
  )
  const notices = joined([...ofPackages, ...ofFiles]).toSorted((a, b) =>
    (a.names[0] ?? "").replace("@", "").localeCompare((b.names[0] ?? "").replace("@", ""), "en"),
  )
  const texts = Object.entries(fullTexts).map(([id, name]) => ({
    id,
    name,
    // The site's own license, which is in the repository already.
    text: read(id === "AGPL-3.0" ? "./LICENSE" : id, root),
  }))
  return { notices, texts }
}
