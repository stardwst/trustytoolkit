import type { Problem } from "./convert.ts"
import { defaults, type Settings } from "./layout.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

/** A check as the page keeps it, with an address for the small picture. */
export type Checked = { problem: Refusal["problem"] } | { thumbnail: string }

export type Outcome =
  | { step: "idle" }
  | { step: "converting"; share: number }
  | { step: "done"; url: string }
  | { step: "failed" }

export type State = {
  files: File[]
  /** The images that can be used, with their small pictures. The others are still being checked. */
  thumbnails: ReadonlyMap<File, string>
  refusals: Refusal[]
  settings: Settings
  outcome: Outcome
}

export type Action =
  | { type: "listed"; files: File[] }
  | { type: "checked"; file: File; check: Checked }
  | { type: "set"; settings: Partial<Settings> }
  | { type: "started" }
  /** What the conversion reports back. */
  | { type: "went"; outcome: Outcome }

export const initial: State = {
  files: [],
  thumbnails: new Map(),
  refusals: [],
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
      return { ...state, thumbnails: new Map([...state.thumbnails, [file, check.thumbnail]]) }
    }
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

export const isChecking = ({ files, thumbnails }: State): boolean =>
  files.some((file) => !thumbnails.has(file))

export const canConvert = (state: State): boolean => state.files.length > 0 && !isChecking(state)

/** One image gives its name to the PDF. */
export const nameOf = (files: File[]): string => {
  const [file, ...others] = files
  if (file === undefined || others.length > 0) return "images.pdf"
  return `${file.name.replace(/\.[^.]+$/, "")}.pdf`
}
