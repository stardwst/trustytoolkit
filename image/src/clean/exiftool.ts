import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

/**
 * ExifTool, for the specs: it knows more kinds of details than anything else, and shares no code with
 * this tool. It needs Perl, which Linux and macOS have.
 */
const program = join(
  dirname(createRequire(import.meta.url).resolve("exiftool-vendored.pl/package.json")),
  "bin/exiftool",
)

const run = (...args: string[]): Buffer =>
  execFileSync("perl", [program, ...args], { stdio: "pipe" })

const inFolder = <Result>(use: (folder: string) => Result): Result => {
  const folder = mkdtempSync(join(tmpdir(), "photo-"))
  try {
    return use(folder)
  } finally {
    rmSync(folder, { recursive: true })
  }
}

/**
 * What ExifTool says about itself and the file on this disk, what it works out from the rest, where
 * in the file the pixels are, and how a HEIC repeats what its picture asks of a decoder.
 */
const aside =
  /^(SourceFile|ExifTool:|System:|Composite:|File:JPEG|QuickTime:(MediaDataOffset|QuickTime_HEVCConfig))/

export type Tags = Record<string, unknown>

/**
 * Every detail in each file, also unknown and repeated ones, by group and name. With them comes
 * `File:ImageDataHash`, a fingerprint of the picture's own data without anything around it.
 * All files are read at once, as starting the program takes longer than reading them.
 */
export const readAll = (ending: string, ...files: Uint8Array[]): Tags[] =>
  inFolder((folder) => {
    const paths = files.map((bytes, index) => {
      const path = join(folder, `${index}.${ending}`)
      writeFileSync(path, bytes)
      return path
    })
    const how = ["-j", "-a", "-u", "-U", "-ee3", "-G1:4", "-s", "-api", "requestall=3"]
    const all: Tags[] = JSON.parse(run(...how, "-all", "-ImageDataHash", ...paths).toString())
    return all.map((tags) =>
      Object.fromEntries(Object.entries(tags).filter(([name]) => !aside.test(name))),
    )
  })

/** Writes details into a file. */
export const plant = (
  bytes: Uint8Array,
  ending: string,
  ...args: string[]
): Uint8Array<ArrayBuffer> =>
  inFolder((folder) => {
    const path = join(folder, `photo.${ending}`)
    writeFileSync(path, bytes)
    run("-q", "-overwrite_original", ...args, path)
    return new Uint8Array(readFileSync(path))
  })
