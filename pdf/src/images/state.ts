import type { Reason } from "./client.ts"
import type { Check, Problem } from "./pdf.ts"
import type { Settings } from "./settings.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

/** The addresses of a page's image, and of the small one that shows which page it is. */
export type Page = { image: string; thumbnail: string }

export type Outcome =
  | { step: "idle" }
  | { step: "converting"; share: number }
  | { step: "done"; pages: Page[]; zip?: string; reduced: boolean }
  | { step: "failed"; reason?: Reason }

export type State = {
  file: File | undefined
  /** How many pages the file has. Not known until it is checked. */
  pages: number | undefined
  /** The file couldn't be checked, as the tool's own code didn't come. */
  stalled: boolean
  refusal: Refusal | undefined
  settings: Settings
  outcome: Outcome
}

export type Action =
  | { type: "picked"; file: File | undefined }
  | { type: "checked"; file: File; check: Check | { problem: "unread" } }
  /** The check couldn't start. */
  | { type: "stalled"; file: File }
  | { type: "retried" }
  | { type: "set"; settings: Settings }
  | { type: "started" }
  /** What the conversion reports back. */
  | { type: "went"; outcome: Outcome }

export const initial: State = {
  file: undefined,
  pages: undefined,
  stalled: false,
  refusal: undefined,
  settings: { quality: "normal", background: "white" },
  outcome: { step: "idle" },
}

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "picked":
      return { ...initial, file: action.file, settings: state.settings }
    case "checked": {
      const { file, check } = action
      // It was removed or replaced in the meantime.
      if (state.file !== file) return state
      return "problem" in check
        ? { ...state, file: undefined, refusal: { file: file.name, problem: check.problem } }
        : { ...state, pages: check.pages }
    }
    case "stalled":
      return state.file === action.file ? { ...state, stalled: true } : state
    case "retried":
      return { ...state, stalled: false }
    case "set":
      return { ...state, settings: action.settings, outcome: { step: "idle" } }
    case "started":
      return { ...state, outcome: { step: "converting", share: 0 } }
    case "went":
      // News of a conversion that a change has ended comes too late.
      return state.outcome.step === "converting" ? { ...state, outcome: action.outcome } : state
  }
}

export const isChecking = ({ file, pages, stalled }: State): boolean =>
  file !== undefined && pages === undefined && !stalled
