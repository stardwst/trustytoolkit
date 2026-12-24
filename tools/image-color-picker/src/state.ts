import { isNamedHeic } from "@trustytoolkit/image/heic"

import type { Opened, Patch, Refused } from "./jobs.ts"
import { numberIn, type Point } from "./point.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Refused | "unread" }

export type Side = "left" | "top"

/** What a person is typing. It may not be the number of a pixel yet. */
export type Draft = { side: Side; text: string }

export type State = {
  file: File | undefined
  /** `undefined` while the file is being looked at. */
  picture: Opened | undefined
  /** The file can't be looked at for now, as the tool's own code didn't come. */
  stalled: boolean
  refusal: Refusal | undefined
  /** Whether the file that was turned away for its name has that of a HEIC photo. */
  heic: boolean
  point: Point
  /** The pixels around the point. They follow it a moment later. */
  patch: Patch | undefined
  draft: Draft | undefined
  /** How the point was moved, if a screen reader should say where it went. */
  aloud: "step" | "typed" | undefined
}

export type Action =
  | { type: "picked"; file: File | undefined }
  /** It isn't of a kind that is used here, and the page already said so. */
  | { type: "rejected"; file: File }
  | { type: "opened"; file: File; answer: Opened | { problem: Refusal["problem"] } }
  | { type: "stalled"; file: File }
  | { type: "retried" }
  | { type: "moved"; point: Point; aloud: boolean }
  | { type: "typed"; draft: Draft }
  /** A field was left. */
  | { type: "left" }
  | { type: "seen"; file: File; patch: Patch }

export const initial: State = {
  file: undefined,
  picture: undefined,
  stalled: false,
  refusal: undefined,
  heic: false,
  point: { left: 0, top: 0 },
  patch: undefined,
  draft: undefined,
  aloud: undefined,
}

const typedIn = ({ side, text }: Draft, picture: Opened): number | undefined =>
  numberIn(text, side === "left" ? picture.width : picture.height)

/** Whether what is typed isn't the number of a pixel. The point then stays where it was. */
export const isUnclear = ({ draft, picture }: State): boolean =>
  draft !== undefined && picture !== undefined && typedIn(draft, picture) === undefined

export const reduce = (state: State, action: Action): State => {
  // What is said about a file that has been replaced since doesn't count.
  const isNew = action.type === "picked" || action.type === "rejected"
  if ("file" in action && !isNew && action.file !== state.file) return state
  switch (action.type) {
    case "rejected":
      return { ...state, refusal: undefined, heic: isNamedHeic(action.file) }
    case "picked":
      return { ...initial, file: action.file }
    case "opened": {
      const { file, answer } = action
      if ("problem" in answer) {
        return { ...initial, refusal: { file: file.name, problem: answer.problem } }
      }
      const { patch } = answer
      return { ...state, picture: answer, patch, point: { left: patch.left, top: patch.top } }
    }
    case "stalled":
      return { ...state, stalled: true }
    case "retried":
      return { ...state, stalled: false }
    case "moved":
      return {
        ...state,
        point: action.point,
        aloud: action.aloud ? "step" : undefined,
        draft: undefined,
      }
    case "typed": {
      const { draft } = action
      const value = state.picture && typedIn(draft, state.picture)
      const point = value === undefined ? state.point : { ...state.point, [draft.side]: value }
      return { ...state, draft, point, aloud: value === undefined ? undefined : "typed" }
    }
    case "left":
      return isUnclear(state) ? state : { ...state, draft: undefined }
    case "seen":
      return { ...state, patch: action.patch }
  }
}
