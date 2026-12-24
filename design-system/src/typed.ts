import { useCallback, useEffect, useRef, useState } from "react"

/** Whether somebody came back to the page. Browsers then fill in again what was chosen or typed. */
export const isReturn = (): boolean => {
  const [entry] = performance.getEntriesByType("navigation")
  return entry instanceof PerformanceNavigationTiming && entry.type === "back_forward"
}

/**
 * The text in a text area. React reads it and never holds it, as it would write a whole book back with
 * every letter. Somebody who comes back to the page finds it empty: at a shared computer that can be
 * the next person, and WebKit fills the text in again.
 */
export const useTyped = () => {
  const area = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState("")

  const empty = useCallback(() => {
    if (area.current !== null) area.current.value = ""
    setText("")
  }, [])

  useEffect(() => {
    if (area.current !== null && isReturn()) area.current.value = ""
    // What was typed before React took over.
    setText(area.current?.value ?? "")

    // A browser can also keep the whole page as it was.
    const forget = ({ persisted }: PageTransitionEvent) => {
      if (persisted) empty()
    }
    addEventListener("pageshow", forget)
    return () => removeEventListener("pageshow", forget)
  }, [empty])

  return { area, text, setText, empty }
}
