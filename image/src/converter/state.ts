import { distinct } from "../names.ts"
import type { Known } from "../neighbors.ts"
import type { Conversion, Converted, Entry, Loss, Problem } from "./protocol.ts"

/** `found` is what it is instead, if it is another kind of picture. */
export type Refused = { file: string; problem: Problem; found?: Known }

export type State = {
  files: File[]
  /** What became of the files so far. The others in the list are waiting or being converted. */
  results: ReadonlyMap<File, Converted>
  refusals: Refused[]
  /** The ZIP with every result, which is made when somebody asks for it. */
  zip: "idle" | "packing" | "failed"
}

export type Action =
  | { type: "listed"; files: File[] }
  | { type: "converted"; file: File; conversion: Conversion }
  | { type: "zip"; step: State["zip"] }

export const initial: State = { files: [], results: new Map(), refusals: [], zip: "idle" }

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "listed": {
      // New files make the last complaints old news.
      const added = action.files.some((file) => !state.files.includes(file))
      return {
        files: action.files,
        results: new Map([...state.results].filter(([file]) => action.files.includes(file))),
        refusals: added ? [] : state.refusals,
        zip: "idle",
      }
    }
    case "converted": {
      const { file, conversion } = action
      // It was removed in the meantime.
      if (!state.files.includes(file)) return state
      if ("problem" in conversion) {
        return {
          ...state,
          files: state.files.filter((other) => other !== file),
          refusals: [...state.refusals, { file: file.name, ...conversion }],
        }
      }
      return { ...state, results: new Map([...state.results, [file, conversion]]) }
    }
    case "zip":
      return { ...state, zip: action.step }
  }
}

export const isConverting = ({ files, results }: State): boolean => results.size < files.length

/** The file being converted: they take turns, in the order of the list. */
export const currentOf = ({ files, results }: State): File | undefined =>
  files.find((file) => !results.has(file))

/** What the results are missing, each thing once. */
export const lossesOf = ({ results }: State): Loss[] => [
  ...new Set([...results.values()].flatMap(({ losses }) => losses)),
]

/** The names of the files whose results have the loss. */
export const filesWith = ({ files, results }: State, loss: Loss): string[] =>
  files.filter((file) => results.get(file)?.losses.includes(loss)).map(({ name }) => name)

export const hasDetails = ({ results }: State): boolean =>
  [...results.values()].some(({ outputs }) => outputs.some(({ detailed }) => detailed))

/** `holiday.heic` without its ending. A name that is only an ending stays. */
const stemOf = (name: string): string => name.replace(/(?<=.)\.[^.]*$/, "")

/** ZIP dates start in 1980. An earlier one would come out as a date far in the future. */
const zipCanSay = (time: number): boolean => new Date(time).getFullYear() >= 1980

/**
 * The results to download, by the file they are from, in the order of the list. No two have the
 * same name, as they may end up in one folder.
 */
export const entriesOf = (
  { files, results }: State,
  extension: string,
  detailed: boolean,
): Map<File, Entry[]> => {
  const outputsOf = (file: File) => results.get(file)?.outputs ?? []
  const names = distinct(
    files.flatMap((file) => {
      const stem = stemOf(file.name)
      const count = outputsOf(file).length
      return outputsOf(file).map((_, index) =>
        count > 1 ? `${stem}-${index + 1}.${extension}` : `${stem}.${extension}`,
      )
    }),
  ).values()
  return new Map(
    files.map((file) => {
      const entries = outputsOf(file).map((output): Entry => {
        const kept = detailed ? output.detailed : undefined
        // The file's date is often when the photo was taken, so it is one of the details.
        return {
          name: names.next().value ?? file.name,
          blob: kept ?? output.blob,
          modified: kept && zipCanSay(file.lastModified) ? file.lastModified : undefined,
        }
      })
      return [file, entries]
    }),
  )
}
