import { matchesGlob } from "node:path"

import { made, type Contents, type Work } from "./contents.ts"

/** Fonts, WebAssembly and other files that aren't code, whose license the code around them hides. */
const opaque = /\.(?:wasm|woff2?|ttf|otf|pfb|bcmap|icc|bin|onnx|json)$/

/** Text files that code loads. Those that are served as they are, such as `robots.txt`, are ours. */
const text = /\.txt$/

/** Files that people could have made elsewhere, among those that are served as they are. */
const foreign = /\.(?:[cm]?js|css)$/

/** What bundlers add of their own, and which package it comes from. */
const helpers = [
  [/^(?:\0?vite\/|__vite)/, "vite"],
  [/^\0?rolldown\//, "rolldown"],
] as const

/** What a build put in the browser. */
export type Shipment = {
  /** The npm packages with code in it. */
  packages: Set<string>
  /** Files that aren't code: the package or the folder they are from, and the path in there. */
  files: Set<string>
  /** Modules that nobody knows the origin of. */
  unknown: Set<string>
}

export const emptyShipment = (): Shipment => ({
  packages: new Set(),
  files: new Set(),
  unknown: new Set(),
})

const withSlashes = (path: string): string => path.replaceAll("\\", "/")

/** A path in the repository, or in a package if the file is made from one of its files. */
const originOf = (path: string, root: string): string => {
  const [folder, origin] =
    Object.entries(made).find(([start]) => path.startsWith(root + start)) ?? []
  return folder === undefined ? path : path.replace(root + folder, `/node_modules/${origin}`)
}

/** Notes where a module or a file of the build comes from. `root` is the repository's folder. */
export const note = (shipment: Shipment, id: string, root: string): void => {
  // Windows has paths with backslashes, and the bundler's have none.
  const ours = withSlashes(root)
  const [plain = ""] = withSlashes(id).split("?")
  const path = originOf(plain, ours)
  const [, name, inside = ""] =
    /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)(?:\/(.*))?$/.exec(path) ?? []
  if (name !== undefined) {
    shipment.packages.add(name)
    if (opaque.test(path)) shipment.files.add(`${name}/${inside}`)
    return
  }
  const helper = helpers.find(([pattern]) => pattern.test(path))?.[1]
  if (helper !== undefined) shipment.packages.add(helper)
  else if (!path.replace(/^\0/, "").startsWith(ours)) shipment.unknown.add(id)
  else if (opaque.test(path) || text.test(path))
    shipment.files.add(path.slice(path.indexOf(ours) + ours.length))
}

/** Notes a file that the build only copies, by its path in the repository. */
export const noteCopied = (shipment: Shipment, path: string): void => {
  if (opaque.test(path) || foreign.test(path)) shipment.files.add(withSlashes(path))
}

type Known = {
  packages: string[]
  contents: Record<string, Contents>
  vendored: Record<string, Work>
}

/** What the notices have to say about a shipment and don't, or the other way around. */
export const problemsOf = (
  shipment: Shipment,
  { packages, contents, vendored }: Known,
): string[] => {
  const described = [
    ...Object.entries(contents).flatMap(([name, { files = [], works = [] }]) =>
      [...files, ...works.flatMap((work) => work.files ?? [])].map((file) => `${name}/${file}`),
    ),
    ...Object.entries(vendored).flatMap(([folder, { files = [] }]) =>
      files.map((file) => `${folder}/${file}`),
    ),
  ]
  return [
    ...[...shipment.packages]
      .filter((name) => !packages.includes(name))
      .map((name) => `${name} reaches the browser without a notice. Add it to packages.ts.`),
    ...packages
      .filter((name) => !shipment.packages.has(name))
      .map((name) => `${name} has a notice, but doesn't reach the browser. Take it out.`),
    ...[...shipment.files]
      .filter((file) => !described.some((pattern) => matchesGlob(file, pattern)))
      .map((file) => `${file} reaches the browser, and contents.ts doesn't say what is in it.`),
    ...described
      .filter((pattern) => ![...shipment.files].some((file) => matchesGlob(file, pattern)))
      .map((pattern) => `contents.ts describes ${pattern}, which doesn't reach the browser.`),
    ...[...shipment.unknown].map((id) => `Nobody knows where ${JSON.stringify(id)} is from.`),
  ]
}
