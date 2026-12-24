import type { Problem } from "@trustytoolkit/image/open"

import type { Color } from "./color.ts"
import { span, type Opened, type Patch } from "./jobs.ts"
import { numberIn, type Point } from "./point.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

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
  point: Point
  /** The pixels around the point. They follow it a moment later. */
  patch: Patch | undefined
  draft: Draft | undefined
  /** Whether to read out where the point went, for people who can't see it. */
  aloud: boolean
}

export type Action =
  | { type: "picked"; file: File | undefined }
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
  point: { left: 0, top: 0 },
  patch: undefined,
  draft: undefined,
  aloud: false,
}

const typedIn = ({ side, text }: Draft, picture: Opened): number | undefined =>
  numberIn(text, side === "left" ? picture.width : picture.height)

/** Whether what is typed isn't the number of a pixel. The point then stays where it was. */
export const isUnclear = ({ draft, picture }: State): boolean =>
  draft !== undefined && picture !== undefined && typedIn(draft, picture) === undefined

/** The color of the pixel in the middle. */
export const colorIn = ({ data }: Patch): Color => {
  const at = ((span * span - 1) / 2) * 4
  const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(at, at + 4)
  return { red, green, blue, alpha }
}

export const reduce = (state: State, action: Action): State => {
  // What is said about a file that has been replaced since doesn't count.
  if ("file" in action && action.type !== "picked" && action.file !== state.file) return state
  switch (action.type) {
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
      return { ...state, point: action.point, aloud: action.aloud, draft: undefined }
    case "typed": {
      const { draft } = action
      const value = state.picture && typedIn(draft, state.picture)
      const point = value === undefined ? state.point : { ...state.point, [draft.side]: value }
      return { ...state, draft, point, aloud: false }
    }
    case "left":
      return isUnclear(state) ? state : { ...state, draft: undefined }
    case "seen":
      return { ...state, patch: action.patch }
  }
}
