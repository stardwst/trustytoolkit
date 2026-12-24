import type { Failure } from "../failure.ts"
import type { Kind } from "../inspect.ts"
import { distinct } from "../names.ts"
import type { Known } from "../neighbors.ts"
import type { Check, Problem } from "../open.ts"
import type { Size } from "../pixels.ts"
import type { Made } from "./protocol.ts"

/**
 * `unread` is a file that couldn't even be looked at, such as one deleted since it was picked.
 * `found` is what a file is instead, if it is another kind of picture.
 */
export type Refusal = { file: string; problem: Problem | "unread"; found?: Known }

export type Info = Kind & Size

/** A file to save. */
export type Download = { name: string; blob: Blob }

export type Failed = { failed: Failure }

export type State<Result extends Made> = {
  files: File[]
  /** The files that can be worked on. The others in the list are still being checked. */
  checked: ReadonlyMap<File, Info>
  /** They can't be checked for now, as the tool's own code didn't come. */
  stalled: boolean
  refusals: Refusal[]
  /** What became of each file since the settings last changed. */
  results: ReadonlyMap<File, Result | Failed>
  working: boolean
}

export type Action<Result extends Made> =
  | { type: "listed"; files: File[] }
  | { type: "checked"; file: File; check: Check | Omit<Refusal, "file"> }
  /** A check couldn't start. */
  | { type: "stalled"; file: File }
  | { type: "retried" }
  /** A setting changed, so what was made before is outdated. */
  | { type: "changed" }
  | { type: "started" }
  | { type: "made"; file: File; result: Result | Failed }
  | { type: "finished" }

export const initial: State<never> = {
  files: [],
  checked: new Map(),
  stalled: false,
  refusals: [],
  results: new Map(),
  working: false,
}

export const reduce = <Result extends Made>(
  state: State<Result>,
  action: Action<Result>,
): State<Result> => {
  switch (action.type) {
    case "listed": {
      const { files } = action
      // Each image stands for itself, so the results of those that stay are still good.
      const results = new Map([...state.results].filter(([file]) => files.includes(file)))
      const added = files.some((file) => !state.files.includes(file))
      return {
        ...state,
        files,
        results,
        refusals: added ? [] : state.refusals,
        // New files get another try, and with no unchecked one left there is nothing to wait for.
        stalled: state.stalled && !added && files.some((file) => !state.checked.has(file)),
        working: false,
      }
    }
    case "checked": {
      const { file, check } = action
      // It was removed in the meantime.
      if (!state.files.includes(file)) return state
      if ("problem" in check) {
        return {
          ...state,
          files: state.files.filter((other) => other !== file),
          refusals: [...state.refusals, { file: file.name, ...check }],
        }
      }
      return { ...state, checked: new Map([...state.checked, [file, check]]) }
    }
    case "stalled":
      return state.files.includes(action.file) ? { ...state, stalled: true } : state
    case "retried":
      return { ...state, stalled: false }
    case "changed":
      return { ...state, results: new Map(), working: false }
    case "started": {
      // Those that failed get another try.
      const results = new Map([...state.results].filter(([, result]) => !isFailed(result)))
      return { ...state, results, working: true }
    }
    case "made":
      // News of work that a change has ended comes too late.
      return state.working
        ? { ...state, results: new Map([...state.results, [action.file, action.result]]) }
        : state
    case "finished":
      return { ...state, working: false }
  }
}

export const isFailed = (result: Made | Failed): result is Failed => "failed" in result

/** The files that nothing is known about yet. */
export const unchecked = ({ files, checked }: State<Made>): File[] =>
  files.filter((file) => !checked.has(file))

export const isChecking = (state: State<Made>): boolean =>
  !state.stalled && unchecked(state).length > 0

/** The files that still have to be made, in the order of the list. */
export const waiting = ({ files, results }: State<Made>): File[] =>
  files.filter((file) => {
    const result = results.get(file)
    return result === undefined || isFailed(result)
  })

/** Whether there is an answer for every file. */
export const isFinished = ({ files, results, working }: State<Made>): boolean =>
  !working && files.every((file) => results.has(file))

/** The images that are made, in the order of the list. */
export const finished = <Result extends Made>({
  files,
  results,
}: State<Result>): { file: File; result: Result }[] =>
  files.flatMap((file) => {
    const result = results.get(file)
    return result === undefined || isFailed(result) ? [] : [{ file, result }]
  })

/**
 * What the new images are saved as, by the file they are from. No two have the same name, as they
 * may end up in one folder.
 */
export const downloadsOf = <Result extends Made>(
  state: State<Result>,
  nameOf: (file: File, result: Result) => string,
): Map<File, Download> => {
  const made = finished(state)
  const names = distinct(made.map(({ file, result }) => nameOf(file, result)))
  return new Map(
    made.map(({ file, result }, index) => [
      file,
      { name: names[index] ?? file.name, blob: result.blob },
    ]),
  )
}
