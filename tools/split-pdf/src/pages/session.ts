import type { About, Check, Problem } from "./document.ts"

/** `unread` is a file that couldn't even be looked at, such as one deleted since it was picked. */
export type Refusal = { file: string; problem: Problem | "unread" }

/** A finished file, ready to be downloaded. */
export type Made = {
  url: string
  name: string
  /** Whether something of the pages that were left out may still be in it. */
  mayHoldMore?: boolean
}

export type Outcome =
  | { step: "idle" }
  | { step: "working"; share: number }
  | { step: "done"; made: Made }
  | { step: "failed" }

export type Session = {
  file?: File
  /** Known once the file has been checked. */
  about?: About
  refusal?: Refusal
  outcome: Outcome
}

export type Action =
  | { type: "picked"; file: File | undefined }
  | { type: "checked"; file: File; check: Check | { problem: "unread" } }
  /** The person wants something else than before. */
  | { type: "changed" }
  | { type: "started" }
  /** What the work reports back. */
  | { type: "went"; outcome: Outcome }

const idle: Outcome = { step: "idle" }

export const initial: Session = { outcome: idle }

export const reduce = (session: Session, action: Action): Session => {
  switch (action.type) {
    case "picked":
      return { file: action.file, outcome: idle }
    case "checked": {
      const { file, check } = action
      // Another one was picked in the meantime.
      if (session.file !== file) return session
      if ("problem" in check) {
        return { refusal: { file: file.name, problem: check.problem }, outcome: idle }
      }
      return { ...session, about: check }
    }
    case "changed":
      return session.outcome === idle ? session : { ...session, outcome: idle }
    case "started":
      return { ...session, outcome: { step: "working", share: 0 } }
    case "went":
      // News of work that a change has ended comes too late.
      return session.outcome.step === "working" ? { ...session, outcome: action.outcome } : session
  }
}

/** What a file is called without its ending. */
export const baseOf = (file: string): string => file.replace(/\.pdf$/i, "") || "document"
