import type { Result } from "./client.ts"
import type { Strength } from "./compress.ts"
import type { Loss, Problem } from "./document.ts"

export type Outcome =
  | { step: "idle" }
  | { step: "checking" }
  | { step: "working"; share: number }
  | { step: "done"; url: string; size: number }
  /** The file can't be made clearly smaller. */
  | { step: "same" }
  | { step: "failed" }
  /** The code that works on PDFs couldn't be downloaded. */
  | { step: "unloaded" }

export type State = {
  file: File | undefined
  strength: Strength
  losses: Loss[]
  /** Whether the file was looked at, so that `losses` says what there is to warn about. */
  checked: boolean
  refusal: { file: string; problem: Problem | "unread" } | undefined
  /** Whether the code that works on PDFs has arrived. */
  ready: boolean
  outcome: Outcome
}

export type Action =
  | { type: "picked"; file: File | undefined }
  | { type: "chose"; strength: Strength }
  | { type: "ready" }
  | { type: "started" }
  | { type: "went"; share: number }
  /** What a job for a file came to. `url` is where its result can be downloaded. */
  | { type: "ended"; file: File; result: Result; url?: string }

export const initial: State = {
  file: undefined,
  strength: "balanced",
  losses: [],
  checked: false,
  refusal: undefined,
  ready: false,
  outcome: { step: "idle" },
}

const refuse = (state: State, file: File, problem: Problem | "unread"): State => ({
  ...state,
  file: undefined,
  losses: [],
  refusal: { file: file.name, problem },
  outcome: { step: "idle" },
})

const end = (state: State, { file, result, url }: Extract<Action, { type: "ended" }>): State => {
  // It was removed or replaced in the meantime.
  if (state.file !== file) return state
  switch (result.type) {
    case "refused":
      return refuse(state, file, result.problem)
    case "checked":
      return "problem" in result.check
        ? refuse(state, file, result.check.problem)
        : { ...state, losses: result.check.losses, checked: true, outcome: { step: "idle" } }
    case "compressed":
      return url === undefined
        ? state
        : { ...state, outcome: { step: "done", url, size: result.blob.size } }
    case "same":
    case "failed":
      return { ...state, outcome: { step: result.type } }
    case "unloaded":
      return { ...state, ready: false, outcome: { step: "unloaded" } }
  }
}

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "picked":
      return {
        ...state,
        file: action.file,
        losses: [],
        checked: false,
        // Taking a file away doesn't make the last complaint old news. A new one does.
        refusal: action.file === undefined ? state.refusal : undefined,
        outcome: { step: action.file === undefined ? "idle" : "checking" },
      }
    case "chose":
      // A result made with another strength is outdated.
      return {
        ...state,
        strength: action.strength,
        outcome: state.outcome.step === "checking" ? state.outcome : { step: "idle" },
      }
    case "ready":
      return { ...state, ready: true }
    case "started":
      return { ...state, outcome: { step: "working", share: 0 } }
    case "went":
      return state.outcome.step === "working"
        ? { ...state, outcome: { step: "working", share: action.share } }
        : state
    case "ended":
      return end(state, action)
  }
}

export const isBusy = ({ outcome }: State): boolean =>
  outcome.step === "checking" || outcome.step === "working"

/** Whether a check found nothing that people should read before their file is compressed. */
export const isClear = (result: Result): boolean =>
  result.type === "checked" && "losses" in result.check && result.check.losses.length === 0

/** How much smaller a result is, in whole percent. Never more than it is, and never "100%". */
export const savingOf = (before: number, after: number): number =>
  Math.floor((1 - after / before) * 100)

/** `report.pdf` becomes `report-compressed.pdf`, so that it doesn't replace the original. */
export const nameOf = (file: File): string => `${file.name.replace(/\.pdf$/i, "")}-compressed.pdf`
