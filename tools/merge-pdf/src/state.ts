import type { Check, Loss, Problem } from "./pdf.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

export type Outcome =
  | { step: "idle" }
  | { step: "merging"; share: number }
  | { step: "done"; url: string }
  | { step: "failed" }

export type State = {
  files: File[]
  /** The files that can be merged. The others in the list are still being checked. */
  checked: ReadonlyMap<File, { losses: Loss[] }>
  refusals: Refusal[]
  outcome: Outcome
}

export type Action =
  | { type: "listed"; files: File[] }
  | { type: "checked"; file: File; check: Check | { problem: "unread" } }
  | { type: "started" }
  /** What the merge reports back. */
  | { type: "went"; outcome: Outcome }

export const initial: State = {
  files: [],
  checked: new Map(),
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
    case "started":
      return { ...state, outcome: { step: "merging", share: 0 } }
    case "went":
      // News of a merge that a change to the list has ended comes too late.
      return state.outcome.step === "merging" ? { ...state, outcome: action.outcome } : state
  }
}

export const isChecking = ({ files, checked }: State): boolean =>
  files.some((file) => !checked.has(file))

export const canMerge = (state: State): boolean => state.files.length > 1 && !isChecking(state)

/** What the files in the list would lose. */
export const lossesOf = ({ files, checked }: State): Loss[] => [
  ...new Set(files.flatMap((file) => checked.get(file)?.losses ?? [])),
]
