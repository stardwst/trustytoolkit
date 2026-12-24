import type { Failure } from "@trustytoolkit/image/failure"
import { isNamedHeic } from "@trustytoolkit/image/heic"
import type { Size } from "@trustytoolkit/image/pixels"
import { plainDigits } from "@trustytoolkit/utils/digits"

import { begin, fit, rangeOf, set, type Area, type Side } from "./frame.ts"
import type { Opened, Refused } from "./jobs.ts"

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
export type Refusal = { file: string; problem: Refused | "unread" }

export type Result = Size & {
  url: string
  bytes: number
  name: string
  /** From 0 to 100, if the picture was compressed with a loss. */
  quality: number | undefined
  /** Whether extra brightness for HDR screens is gone. */
  dimmed: boolean
  renewed: boolean
  /** Whether colors can still be under its see-through parts. */
  veiled: boolean
}

export type Outcome =
  | { step: "ready" }
  | { step: "working" }
  | { step: "done"; result: Result }
  | { step: "failed"; reason: Failure }

/** What people have typed. It may not be a number yet, or not one that can be used. */
export type Drafts = Partial<Record<Side, string>>

export type State = {
  /** The one on the page. */
  file: File | undefined
  picture: Opened | undefined
  /** One that is being looked at. If it can't be used, the one on the page stays. */
  next: File | undefined
  /** It can't be looked at for now, as the tool's own code didn't come. */
  stalled: boolean
  refusal: Refusal | undefined
  /** The last file that was turned away by its kind is a HEIC photo. */
  heic: boolean
  proportions: Proportions
  area: Area
  drafts: Drafts
  /** The field in use, and the frame before, so that `3000` isn't held up by what `3` did to it. */
  typing: { side: Side; before: Area } | undefined
  outcome: Outcome
}

export type Action =
  | { type: "picked"; file: File | undefined }
  /** A file was turned away before it was looked at. The page says so, and one refusal is enough. */
  | { type: "rejected"; file: File }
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
  next: undefined,
  stalled: false,
  refusal: undefined,
  heic: false,
  proportions: "free",
  area: { left: 0, top: 0, width: 1, height: 1 },
  drafts: {},
  typing: undefined,
  outcome: ready,
}

const numberIn = (side: Side, typed: string, state: State): number | undefined => {
  const text = plainDigits(typed)
  if (state.picture === undefined || !/^\s*\d+\s*$/.test(text)) return undefined
  const { least, most } = rangeOf(side, state.picture, proportions[state.proportions])
  const value = Number(text)
  return value >= least && value <= most ? value : undefined
}

/** What is typed and can't be used, so that the frame doesn't say what the person wants. */
export const unclear = (state: State): Drafts =>
  Object.fromEntries(
    Object.entries(state.drafts).filter(
      ([side, text]) => numberIn(side as Side, text, state) === undefined,
    ),
  )

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "picked":
      if (action.file === undefined) return { ...initial, proportions: state.proportions }
      return {
        ...state,
        next: action.file,
        stalled: false,
        refusal: undefined,
        outcome: state.outcome.step === "working" ? ready : state.outcome,
      }
    case "rejected":
      return { ...state, refusal: undefined, heic: isNamedHeic(action.file) }
    case "opened": {
      const { file, answer } = action
      // Another one was picked in the meantime.
      if (file !== state.next) return state
      if ("problem" in answer) {
        const refusal = { file: file.name, problem: answer.problem }
        return { ...state, next: undefined, refusal }
      }
      const area = begin(answer, proportions[state.proportions])
      return { ...initial, file, picture: answer, proportions: state.proportions, area }
    }
    case "stalled":
      return action.file === state.next ? { ...state, stalled: true } : state
    case "retried":
      return { ...state, stalled: false }
    case "shaped": {
      const { picture, area } = state
      const chosen = proportions[action.proportions]
      return {
        ...state,
        proportions: action.proportions,
        area: picture && chosen ? fit(area, picture, chosen) : area,
        drafts: {},
        typing: undefined,
        outcome: ready,
      }
    }
    case "framed":
      return { ...state, area: action.area, drafts: {}, typing: undefined, outcome: ready }
    case "typed": {
      const { picture, typing, drafts } = state
      if (picture === undefined) return state
      const { side, text } = action
      const before = typing?.side === side ? typing.before : state.area
      const value = numberIn(side, text, state)
      const area =
        value === undefined
          ? before
          : set(before, side, value, picture, proportions[state.proportions])
      return {
        ...state,
        drafts: { ...drafts, [side]: text },
        typing: { side, before },
        area,
        outcome: ready,
      }
    }
    case "left":
      return { ...state, drafts: unclear(state), typing: undefined }
    case "went":
      // Who crops goes on with the picture on the page, also if the next one is stuck.
      return { ...state, next: undefined, stalled: false, outcome: action.outcome }
  }
}
