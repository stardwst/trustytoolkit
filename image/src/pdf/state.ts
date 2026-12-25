import type { Known } from "../neighbors.ts"
import type { Problem } from "./convert.ts"
import { defaults, type Settings } from "./layout.ts"
import type { Notice } from "./notices.ts"

/**
 * `unread` is a file that couldn't even be looked at, such as one deleted since it was picked.
 * `found` is what a file is instead, if it is another kind of picture.
 */
export type Refusal = { file: string; problem: Problem | "unread"; found?: Known }

/** A check as the page keeps it, with an address for the small picture. */
export type Checked =
  | { problem: Refusal["problem"]; found?: Known }
  | { thumbnail: string; notices?: Notice[] }

export type Outcome =
  | { step: "idle" }
  | { step: "converting"; share: number }
  /**
   * `renewed` are the names of damaged files, whose pictures had to be saved anew, and `adjusted` those
   * of files whose colors Firefox fitted to the screen.
   */
  | { step: "done"; url: string; renewed: string[]; adjusted?: string[] }
  /** `unloaded` if the tool's own code didn't come. */
  | { step: "failed"; unloaded?: boolean }

export type State = {
  files: File[]
  /** The images that can be used, with their small pictures. The others are yet to be checked. */
  thumbnails: ReadonlyMap<File, string>
  /** What the pages of some images won't show. */
  notices: ReadonlyMap<File, Notice[]>
  /** They can't be checked for now, as the tool's own code didn't come. */
  stalled: boolean
  refusals: Refusal[]
  settings: Settings
  outcome: Outcome
}

export type Action =
  | { type: "listed"; files: File[] }
  | { type: "checked"; file: File; check: Checked }
  /** A check couldn't start. */
  | { type: "stalled"; file: File }
  | { type: "retried" }
  | { type: "set"; settings: Partial<Settings> }
  | { type: "started" }
  /** What the conversion reports back. */
  | { type: "went"; outcome: Outcome }

export const initial: State = {
  files: [],
  thumbnails: new Map(),
  notices: new Map(),
  refusals: [],
  stalled: false,
  settings: defaults,
  outcome: { step: "idle" },
}

export const reduce = (state: State, action: Action): State => {
  switch (action.type) {
    case "listed": {
      // Any change makes the last result outdated. New files make the last complaints old news.
      const { files } = action
      const added = files.some((file) => !state.files.includes(file))
      return {
        ...state,
        files,
        thumbnails: new Map([...state.thumbnails].filter(([file]) => files.includes(file))),
        notices: new Map([...state.notices].filter(([file]) => files.includes(file))),
        refusals: added ? [] : state.refusals,
        // New files get another try, and with no unchecked one left there is nothing to wait for.
        stalled: state.stalled && !added && files.some((file) => !state.thumbnails.has(file)),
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
          refusals: [...state.refusals, { file: file.name, ...check }],
        }
      }
      return {
        ...state,
        thumbnails: new Map([...state.thumbnails, [file, check.thumbnail]]),
        notices: new Map([...state.notices, [file, check.notices ?? []]]),
      }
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
    case "started":
      return { ...state, outcome: { step: "converting", share: 0 } }
    case "went":
      // News of a conversion that a change has ended comes too late.
      return state.outcome.step === "converting" ? { ...state, outcome: action.outcome } : state
  }
}

/** The names of the files whose pages won't show this. */
export const filesWith = ({ files, notices }: State, notice: Notice): string[] =>
  files.filter((file) => notices.get(file)?.includes(notice)).map(({ name }) => name)

const isUnchecked = ({ files, thumbnails }: State): boolean =>
  files.some((file) => !thumbnails.has(file))

export const isChecking = (state: State): boolean => !state.stalled && isUnchecked(state)

export const canConvert = (state: State): boolean => state.files.length > 0 && !isUnchecked(state)

/** One image gives its name to the PDF. */
export const nameOf = (files: File[]): string => {
  const [file, ...others] = files
  if (file === undefined || others.length > 0) return "images.pdf"
  return `${file.name.replace(/\.[^.]+$/, "")}.pdf`
}
