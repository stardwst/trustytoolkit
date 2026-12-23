import type { Check, Loss, Problem } from "./pdf.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

export type Outcome =
  | { step: "idle" }
  | { step: "merging"; share: number }
  | { step: "done"; url: string }
  /** `unloaded` if the tool's own code didn't come. */
  | { step: "failed"; unloaded: boolean }

export type State = {
  files: File[]
  /** The files that can be merged. The others in the list are still being checked. */
  checked: ReadonlyMap<File, { losses: Loss[] }>
  /** Files can't be checked for now, as the tool's own code didn't come. */
  stalled: boolean
  refusals: Refusal[]
  outcome: Outcome
}

export type Action =
  | { type: "listed"; files: File[] }
  | { type: "checked"; file: File; check: Check | { problem: "unread" } }
  /** A check couldn't start. */
  | { type: "stalled"; file: File }
  | { type: "retried" }
  | { type: "started" }
  /** What the merge reports back. */
  | { type: "went"; outcome: Outcome }

export const initial: State = {
  files: [],
  checked: new Map(),
  stalled: false,
  refusals: [],
  outcome: { step: "idle" },
}

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "listed": {
      // Any change makes the last result outdated. New files make the last complaints old news.
      const added = action.files.some((file) => !state.files.includes(file))
      return {
        ...state,
        files: action.files,
        refusals: added ? [] : state.refusals,
        // New files get another try, and with no unchecked one left there is nothing to wait for.
        stalled: state.stalled && !added && action.files.some((file) => !state.checked.has(file)),
        outcome: { step: "idle" },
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
          refusals: [...state.refusals, { file: file.name, problem: check.problem }],
        }
      }
      return { ...state, checked: new Map([...state.checked, [file, check]]) }
    }
    case "stalled":
      return state.files.includes(action.file) ? { ...state, stalled: true } : state
    case "retried":
      return { ...state, stalled: false }
    case "started":
      return { ...state, outcome: { step: "merging", share: 0 } }
    case "went":
      // News of a merge that a change to the list has ended comes too late.
      return state.outcome.step === "merging" ? { ...state, outcome: action.outcome } : state
  }
}

/** The files that nothing is known about yet. */
export const unchecked = ({ files, checked }: State): File[] =>
  files.filter((file) => !checked.has(file))

export const isChecking = (state: State): boolean => !state.stalled && unchecked(state).length > 0

export const canMerge = (state: State): boolean =>
  state.files.length > 1 && unchecked(state).length === 0

/** What the files in the list would lose. */
export const lossesOf = ({ files, checked }: State): Loss[] => [
  ...new Set(files.flatMap((file) => checked.get(file)?.losses ?? [])),
]
