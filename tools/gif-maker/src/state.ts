import type { Failure } from "@trustytoolkit/image/failure"
import { isNamedHeic } from "@trustytoolkit/image/heic"

import { isEnlarged, isOtherShape, place } from "./compose.ts"
import type { Guess, Looked, Order, Refused } from "./jobs.ts"
import {
  initial as defaults,
  limitFor,
  playsOf,
  sizeOf,
  timeOf,
  type Settings,
} from "./settings.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Refused | "unread" }

/** A picture of the list, with an address for its small copy. */
export type Known = Omit<Looked, "thumbnail"> & { url: string }

export type Result = { url: string; still: string; bytes: number }

export type Outcome =
  | { step: "idle" }
  | { step: "working"; share: number }
  | { step: "done"; result: Result }
  | { step: "failed"; reason: Failure }

export type State = {
  files: File[]
  /** What is known about the files. The others are yet to be looked at. */
  known: ReadonlyMap<File, Known>
  /** They can't be looked at for now, as the tool's own code didn't come. */
  stalled: boolean
  refusals: Refusal[]
  /** Whether files that were turned away for their names have those of HEIC photos. */
  heic: "none" | "some" | "all"
  settings: Settings
  /** The times that pictures have of their own, as they are typed. */
  times: ReadonlyMap<File, string>
  outcome: Outcome
}

export type Action =
  | { type: "listed"; files: File[] }
  /** They aren't of a kind that is used here, and the page already said so. */
  | { type: "rejected"; files: File[] }
  | { type: "looked"; file: File; answer: Known | { problem: Refusal["problem"] } }
  | { type: "stalled"; file: File }
  | { type: "retried" }
  | { type: "set"; settings: Partial<Settings> }
  | { type: "timed"; file: File; time: string }
  | { type: "started" }
  | { type: "stopped" }
  /** What the work reports back. */
  | { type: "went"; outcome: Outcome }

export const initial: State = {
  files: [],
  known: new Map(),
  stalled: false,
  refusals: [],
  heic: "none",
  settings: defaults,
  times: new Map(),
  outcome: { step: "idle" },
}

const only = <Value>(map: ReadonlyMap<File, Value>, files: File[]) =>
  new Map([...map].filter(([file]) => files.includes(file)))

const heicOf = (files: File[]): State["heic"] => {
  const count = files.filter(isNamedHeic).length
  if (count === 0) return "none"
  return count === files.length ? "all" : "some"
}

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "rejected":
      return { ...state, heic: heicOf(action.files) }
    case "listed": {
      const { files } = action
      const added = files.some((file) => !state.files.includes(file))
      return {
        ...state,
        files,
        known: only(state.known, files),
        times: only(state.times, files),
        // New files make the last complaints old news, and get another try.
        refusals: added ? [] : state.refusals,
        stalled: state.stalled && !added && files.some((file) => !state.known.has(file)),
        outcome: { step: "idle" },
      }
    }
    case "looked": {
      const { file, answer } = action
      // It was removed in the meantime.
      if (!state.files.includes(file)) return state
      if ("problem" in answer) {
        return {
          ...state,
          files: state.files.filter((other) => other !== file),
          refusals: [...state.refusals, { file: file.name, problem: answer.problem }],
        }
      }
      return { ...state, known: new Map([...state.known, [file, answer]]) }
    }
    case "stalled":
      return state.files.includes(action.file) ? { ...state, stalled: true } : state
    case "retried":
      return { ...state, stalled: false }
    case "set":
      return {
        ...state,
        settings: { ...state.settings, ...action.settings },
        outcome: { step: "idle" },
      }
    case "timed":
      return {
        ...state,
        times: new Map([...state.times, [action.file, action.time]]),
        outcome: { step: "idle" },
      }
    case "started":
      return { ...state, outcome: { step: "working", share: 0 } }
    case "stopped":
      return { ...state, outcome: { step: "idle" } }
    case "went":
      // News of work that a change has ended comes too late.
      return state.outcome.step === "working" ? { ...state, outcome: action.outcome } : state
  }
}

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

/** New files come after the others, by name, as browsers hand over several in an order of their own. */
export const arranged = (files: File[], next: File[]): File[] => [
  ...next.filter((file) => files.includes(file)),
  ...next
    .filter((file) => !files.includes(file))
    .toSorted((one, other) => names.compare(one.name, other.name)),
]

/** What a picture's own field shows. */
export const timeFor = ({ times, settings }: State, file: File): string =>
  times.get(file) ?? settings.time

const isUnknown = ({ files, known }: State): boolean => files.some((file) => !known.has(file))

export const isLooking = (state: State): boolean => !state.stalled && isUnknown(state)

/** The pictures that are known, in their order. */
const pictures = ({ files, known }: State): Known[] =>
  files.flatMap((file) => known.get(file) ?? [])

/** The first picture, whose shape the GIF gets. */
export const leader = (state: State): Known | undefined =>
  state.files[0] && state.known.get(state.files[0])

/** What the settings do to the pictures at hand. */
export type Effects = {
  /** Some have another shape than the GIF, so it matters how they are placed. */
  shaped: boolean
  /** Something shows through some, or there is space beside them, so the background matters. */
  open: boolean
  enlarged: boolean
  adjusted: boolean
}

export const effectsOf = (state: State): Effects => {
  const { settings } = state
  const first = leader(state)
  const size = first && sizeOf(settings, first)
  const all = pictures(state)
  const shaped = size !== undefined && all.some((picture) => isOtherShape(picture, size))
  return {
    shaped,
    open: all.some(({ clear }) => clear) || (shaped && settings.fitting === "fit"),
    enlarged:
      size !== undefined &&
      all.some((picture) => isEnlarged(place(picture, size, settings.fitting))),
    adjusted: all.some(({ adjusted }) => adjusted),
  }
}

/** Why there can't be a GIF yet. The fields say themselves what is wrong with them. */
export type Lack = "pictures" | "fields" | { limit: { width: number; height: number } }

/** What to make, or why it can't be made. `undefined` while the files are being looked at. */
export const orderOf = (state: State): Order | { lack: Lack } | undefined => {
  const { files, settings } = state
  const first = leader(state)
  if (first === undefined || isUnknown(state)) return undefined
  if (files.length < 2) return { lack: "pictures" }
  const size = sizeOf(settings, first)
  const plays = playsOf(settings)
  const shared = timeOf(settings.time)
  const times = files.flatMap(
    (file) => (settings.timing === "own" ? timeOf(timeFor(state, file)) : shared) ?? [],
  )
  if (size === undefined || plays === undefined || times.length < files.length) {
    return { lack: "fields" }
  }
  const limit = limitFor(size, settings.locked ? first : size, files.length)
  if (limit !== undefined) return { lack: { limit } }
  const { fitting, background, color, mixed } = settings
  return {
    files,
    times,
    plays,
    size,
    fitting,
    background: background === "color" ? color : undefined,
    mixed,
  }
}

/** By how much mixed dots change the size, in percent, or 0 if that isn't worth a word. */
export const priceOf = ({ plain, mixed }: Guess): number => {
  const percent = Math.round((mixed / plain - 1) * 100)
  return Math.abs(percent) < 2 ? 0 : percent
}
