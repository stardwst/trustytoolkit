import type { Failure } from "@trustytoolkit/image/failure"
import type { Problem } from "@trustytoolkit/image/open"
import type { Size } from "@trustytoolkit/image/pixels"

import { begin, fit, rangeOf, set, type Area, type Side } from "./frame.ts"
import type { Opened } from "./jobs.ts"

/** The proportions on offer, wide ones first and then the same upright. */
export const proportions = {
  free: undefined,
  "1:1": { width: 1, height: 1 },
  "4:3": { width: 4, height: 3 },
  "3:2": { width: 3, height: 2 },
  "16:9": { width: 16, height: 9 },
  "3:4": { width: 3, height: 4 },
  "2:3": { width: 2, height: 3 },
  "9:16": { width: 9, height: 16 },
} satisfies Record<string, Size | undefined>

export type Proportions = keyof typeof proportions

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

export type Result = Size & { url: string; bytes: number; name: string }

export type Outcome =
  | { step: "ready" }
  | { step: "working" }
  | { step: "done"; result: Result }
  | { step: "failed"; reason: Failure }

/** What a person is typing. It may not be a number yet, or not one that can be used. */
export type Draft = {
  side: Side
  text: string
  /** The frame before, so that `3000` isn't held up by what `3` did to it. */
  before: Area
}

export type State = {
  file: File | undefined
  /** `undefined` while the file is being looked at. */
  picture: Opened | undefined
  /** The file can't be looked at for now, as the tool's own code didn't come. */
  stalled: boolean
  refusal: Refusal | undefined
  proportions: Proportions
  area: Area
  draft: Draft | undefined
  outcome: Outcome
}

export type Action =
  | { type: "picked"; file: File | undefined }
  | { type: "opened"; file: File; answer: Opened | { problem: Refusal["problem"] } }
  | { type: "stalled"; file: File }
  | { type: "retried" }
  | { type: "shaped"; proportions: Proportions }
  /** The frame was moved or pulled. */
  | { type: "framed"; area: Area }
  | { type: "typed"; side: Side; text: string }
  /** A field was left. */
  | { type: "left" }
  | { type: "went"; outcome: Outcome }

const ready: Outcome = { step: "ready" }

export const initial: State = {
  file: undefined,
  picture: undefined,
  stalled: false,
  refusal: undefined,
  proportions: "free",
  area: { left: 0, top: 0, width: 1, height: 1 },
  draft: undefined,
  outcome: ready,
}

const numberIn = ({ side, text }: Draft, state: State): number | undefined => {
  if (state.picture === undefined || !/^\s*\d+\s*$/.test(text)) return undefined
  const { least, most } = rangeOf(side, state.picture, proportions[state.proportions])
  const value = Number(text)
  return value >= least && value <= most ? value : undefined
}

/** Whether what is typed can't be used, so that the frame doesn't say what the person wants. */
export const isUnclear = (state: State): boolean =>
  state.draft !== undefined && numberIn(state.draft, state) === undefined

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "picked":
      return { ...initial, file: action.file, proportions: state.proportions }
    case "opened": {
      const { file, answer } = action
      // Another one was picked in the meantime.
      if (file !== state.file) return state
      if ("problem" in answer) {
        const refusal = { file: file.name, problem: answer.problem }
        return { ...initial, proportions: state.proportions, refusal }
      }
      const area = begin(answer, proportions[state.proportions])
      return { ...state, picture: answer, area, outcome: ready }
    }
    case "stalled":
      return action.file === state.file ? { ...state, stalled: true } : state
    case "retried":
      return { ...state, stalled: false }
    case "shaped": {
      const { picture, area } = state
      const chosen = proportions[action.proportions]
      return {
        ...state,
        proportions: action.proportions,
        area: picture && chosen ? fit(area, picture, chosen) : area,
        draft: undefined,
        outcome: ready,
      }
    }
    case "framed":
      return { ...state, area: action.area, draft: undefined, outcome: ready }
    case "typed": {
      const { picture, draft: last } = state
      if (picture === undefined) return state
      const { side, text } = action
      const before = last?.side === side ? last.before : state.area
      const draft = { side, text, before }
      const value = numberIn(draft, state)
      const area =
        value === undefined
          ? before
          : set(before, side, value, picture, proportions[state.proportions])
      return { ...state, draft, area, outcome: ready }
    }
    case "left":
      return isUnclear(state) ? state : { ...state, draft: undefined }
    case "went":
      return { ...state, outcome: action.outcome }
  }
}
