import { useState } from "react"

type Outcome = "copied" | "blocked"

/** Copies a text, and says how that went for as long as the text stays the same. */
export const useCopy = (text: string) => {
  const [last, setLast] = useState<{ text: string; outcome: Outcome }>()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setLast({ text, outcome: "copied" })
    } catch {
      setLast({ text, outcome: "blocked" })
    }
  }

  return { copy, outcome: last?.text === text ? last.outcome : undefined }
}
