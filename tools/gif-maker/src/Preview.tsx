import { Button } from "@trustytoolkit/design-system/button"
import { cn } from "@trustytoolkit/utils/cn"
import { useEffect, useState } from "react"

import type { Messages } from "./tool.ts"

type Props = {
  messages: Messages
  /** The addresses of the GIF, and of its first picture. */
  url: string
  still: string
  /** Whether something may show through it. */
  clear: boolean
}

const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** The GIF as it will be, which starts by itself unless a person has asked for less motion. */
export const Preview = ({ messages, url, still, clear }: Props) => {
  const [playing, setPlaying] = useState(() => !prefersStill())
  const [run, setRun] = useState(0)

  // A GIF that has run its number of times only starts again as a new picture.
  const play = () => {
    setPlaying(!playing)
    setRun(run + 1)
  }

  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)")
    const stop = () => query.matches && setPlaying(false)
    query.addEventListener("change", stop)
    return () => query.removeEventListener("change", stop)
  }, [])

  return (
    <div className="flex flex-col items-center gap-3">
      <img
        key={run}
        src={playing ? `${url}#${run}` : still}
        alt={messages.preview}
        className={cn(
          "max-h-[70vh] max-w-full border border-line object-contain",
          clear &&
            "bg-[repeating-conic-gradient(var(--color-line)_0_25%,var(--color-surface)_0_50%)] bg-size-[1rem_1rem]",
        )}
      />
      <Button variant="outline" onClick={play}>
        {playing ? messages.pause : messages.play}
      </Button>
    </div>
  )
}
