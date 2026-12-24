import { useEffect } from "react"

const holdsFiles = ({ dataTransfer }: DragEvent): boolean =>
  dataTransfer?.types.includes("Files") ?? false

/**
 * Takes files that are dropped anywhere on the page. Without this, the browser would open the file in
 * place of the page, and what was typed there would be gone. `take` also gets what they were dropped on.
 */
export const useDrop = (
  active: boolean,
  take: (files: File[], target: EventTarget | null) => void,
): void => {
  useEffect(() => {
    if (!active) return
    const control = new AbortController()
    const options = { capture: true, signal: control.signal }
    const allow = (event: DragEvent) => {
      if (holdsFiles(event)) event.preventDefault()
    }
    const drop = (event: DragEvent) => {
      if (!holdsFiles(event)) return
      event.preventDefault()
      event.stopPropagation()
      take([...(event.dataTransfer?.files ?? [])], event.target)
    }
    addEventListener("dragover", allow, options)
    addEventListener("drop", drop, options)
    return () => control.abort()
  }, [active, take])
}
