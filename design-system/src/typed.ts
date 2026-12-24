import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

/** Whether somebody came back to the page. Browsers then fill in again what was chosen or typed. */
export const isReturn = (): boolean => {
  const [entry] = performance.getEntriesByType("navigation")
  return entry instanceof PerformanceNavigationTiming && entry.type === "back_forward"
}

/** Forgets what a person gave to the page, when a browser has kept the whole page for their return. */
export const useReturn = (forget: () => void): void => {
  useEffect(() => {
    const listen = ({ persisted }: PageTransitionEvent) => {
      if (persisted) forget()
    }
    addEventListener("pageshow", listen)
    return () => removeEventListener("pageshow", listen)
  }, [forget])
}

/** For a text area with a result. WebKit fills in the old one too, for somebody who comes back. */
export const useResultArea = (): RefObject<HTMLTextAreaElement | null> => {
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (area.current !== null && isReturn()) area.current.value = ""
  }, [])
  return area
}

/**
 * The text in a text area, or in an input: `useTyped<HTMLInputElement>()`. React reads it and never holds it, as it would write a whole book back with
 * every letter. Somebody who comes back to the page finds it empty: at a shared computer that can be
 * the next person, and WebKit fills the text in again.
 */
export const useTyped = <
  Element extends HTMLInputElement | HTMLTextAreaElement = HTMLTextAreaElement,
>() => {
  const area = useRef<Element>(null)
  const [text, setText] = useState("")

  const empty = useCallback(() => {
    if (area.current !== null) area.current.value = ""
    setText("")
  }, [])

  useEffect(() => {
    if (area.current !== null && isReturn()) area.current.value = ""
    // What was typed before React took over.
    setText(area.current?.value ?? "")
  }, [])
  useReturn(empty)

  return { area, text, setText, empty }
}
