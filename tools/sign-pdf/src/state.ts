import type { Art, Box } from "./art.ts"
import type { DateFormat } from "./dates.ts"
import type { Problem, Warning } from "./pdf.ts"
import type { Kind } from "./placement.ts"
import type { Viewer } from "./viewer.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

/** The PDF to sign. `viewer` is there once it has been checked and opened. */
export type Paper = { file: File; viewer?: Viewer; warnings: Warning[] }

/** A signature or a date on a page. `format` is how a date is written. */
export type Mark = {
  id: number
  kind: Kind
  page: number
  art: Art
  box: Box
  format?: DateFormat
}

export type Outcome =
  | { step: "idle" }
  | { step: "signing" }
  | { step: "done"; url: string }
  | { step: "failed" }

export type State = {
  paper?: Paper
  refusal?: Refusal
  /** The page that is shown, counted from 0. */
  page: number
  marks: Mark[]
  selected?: number
  /** What the next signature on the page looks like. It outlives the paper, to sign several. */
  signature?: Art
  outcome: Outcome
}

export type Action =
  | { type: "chosen"; file: File | undefined }
  | { type: "refused"; file: File; problem: Refusal["problem"] }
  | { type: "opened"; file: File; viewer: Viewer; warnings: Warning[] }
  | { type: "turned"; page: number }
  | { type: "made"; signature: Art }
  | { type: "placed"; mark: Mark }
  | { type: "changed"; id: number; change: Partial<Pick<Mark, "art" | "box" | "format">> }
  | { type: "removed"; id: number }
  | { type: "selected"; id: number | undefined }
  | { type: "started" }
  /** What signing reports back. */
  | { type: "went"; outcome: Outcome }

const idle: Outcome = { step: "idle" }

export const initial: State = { page: 0, marks: [], outcome: idle }

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "chosen":
      return {
        ...initial,
        ...(state.signature && { signature: state.signature }),
        ...(action.file && { paper: { file: action.file, warnings: [] } }),
      }
    case "refused": {
      // Another file was chosen in the meantime.
      if (state.paper?.file !== action.file) return state
      const { paper: _, ...rest } = state
      return { ...rest, refusal: { file: action.file.name, problem: action.problem } }
    }
    case "opened": {
      const { file, viewer, warnings } = action
      return state.paper?.file === file ? { ...state, paper: { file, viewer, warnings } } : state
    }
    case "turned":
      return { ...state, page: action.page, selected: undefined }
    case "made":
      return { ...state, signature: action.signature }
    case "placed":
      return {
        ...state,
        marks: [...state.marks, action.mark],
        selected: action.mark.id,
        outcome: idle,
      }
    case "changed":
      return {
        ...state,
        marks: state.marks.map((mark) =>
          mark.id === action.id ? { ...mark, ...action.change } : mark,
        ),
        outcome: idle,
      }
    case "removed":
      return {
        ...state,
        marks: state.marks.filter(({ id }) => id !== action.id),
        selected: undefined,
        outcome: idle,
      }
    case "selected":
      return { ...state, selected: action.id }
    case "started":
      return { ...state, outcome: { step: "signing" } }
    case "went":
      // News of a signing that a change has ended comes too late.
      return state.outcome.step === "signing" ? { ...state, outcome: action.outcome } : state
  }
}

/** Counts a kind by itself, in the order of placing: the second signature, the first date. */
export const numberOf = (marks: readonly Mark[], { id, kind }: Mark): number =>
  marks.filter((mark) => mark.kind === kind).findIndex((mark) => mark.id === id) + 1

/** The pages with something on them, in their order. */
export const pagesWith = (marks: readonly Mark[]): number[] =>
  [...new Set(marks.map(({ page }) => page))].toSorted((one, other) => one - other)

export const nameOfResult = (file: string): string => `${file.replace(/\.pdf$/i, "")}-signed.pdf`
