import type { Report } from "./photo.ts"
import type { Problem, Result } from "./worker.ts"

export type Refused = { file: string; problem: Problem }

/** `lost` says that the tool's own code didn't come. */
export type Failure = Problem | "lost"

export type State = {
  files: File[]
  /** What was found in each file. Those that are missing are still being looked at. */
  reports: ReadonlyMap<File, Report>
  results: ReadonlyMap<File, Result | { problem: Failure }>
  refused: Refused[]
  /** Files can't be looked at for now, as the tool's own code didn't come. */
  stalled: boolean
  working: boolean
}

export type Action =
  | { type: "listed"; files: File[] }
  | { type: "looked"; file: File; report: Report | { problem: Problem } }
  | { type: "stalled" }
  | { type: "retried" }
  | { type: "started" }
  | { type: "cleaned"; file: File; result: Result | { problem: Failure } }
  | { type: "finished" }

export const initial: State = {
  files: [],
  reports: new Map(),
  results: new Map(),
  refused: [],
  stalled: false,
  working: false,
}

const only = <Value>(map: ReadonlyMap<File, Value>, files: File[]): ReadonlyMap<File, Value> =>
  new Map([...map].filter(([file]) => files.includes(file)))

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "listed": {
      const { files } = action
      const added = files.some((file) => !state.files.includes(file))
      return {
        ...state,
        files,
        // Each photo stands for itself, so what is known of those that stay is still good.
        reports: only(state.reports, files),
        results: only(state.results, files),
        refused: added ? [] : state.refused,
        stalled: false,
        working: false,
      }
    }
    case "looked": {
      const { file, report } = action
      // It was removed in the meantime.
      if (!state.files.includes(file)) return state
      if (!("problem" in report)) {
        return { ...state, reports: new Map([...state.reports, [file, report]]) }
      }
      return {
        ...state,
        files: state.files.filter((other) => other !== file),
        refused: [...state.refused, { file: file.name, problem: report.problem }],
      }
    }
    case "stalled":
      return { ...state, stalled: unseen(state).length > 0 }
    case "retried":
      return { ...state, stalled: false }
    case "started": {
      const done = [...state.results].filter(([, result]) => !("problem" in result))
      return { ...state, results: new Map(done), working: true }
    }
    case "cleaned":
      return state.files.includes(action.file)
        ? { ...state, results: new Map([...state.results, [action.file, action.result]]) }
        : state
    case "finished":
      return { ...state, working: false }
  }
}

/** The files that nothing is known about yet. */
export const unseen = ({ files, reports }: State): File[] =>
  files.filter((file) => !reports.has(file))

/** The photos that still have their details, in the order of the list. */
export const waiting = ({ files, results }: State): File[] =>
  files.filter((file) => {
    const result = results.get(file)
    return result === undefined || "problem" in result
  })

/** The new files, once there is an answer for every photo. */
export const finished = ({ files, results, working }: State): { file: File; result: Result }[] => {
  if (working || files.some((file) => !results.has(file))) return []
  return files.flatMap((file) => {
    const result = results.get(file)
    return result === undefined || "problem" in result ? [] : [{ file, result }]
  })
}
