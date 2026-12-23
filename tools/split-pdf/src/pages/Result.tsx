import { Button } from "@trustytoolkit/design-system/button"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Status } from "@trustytoolkit/design-system/workspace"
import { useId } from "react"

import type { Outcome } from "./session.ts"

type Props = {
  outcome: Outcome
  /** What the button is called, and what to say while and after it works. */
  messages: {
    make: string
    making: string
    done: string
    failed: string
    unloaded: string
    download: string
  }
  /** What the button will do, or what is missing before it can. */
  hint: string
  isReady: boolean
  onMake: () => void
}

/** The main button of a tool, and what becomes of pressing it. */
export const Result = ({ outcome, messages, hint, isReady, onMake }: Props) => {
  const id = useId()
  const isDone = outcome.step === "done"
  const failure =
    outcome.step === "failed" && outcome.unloaded ? messages.unloaded : messages.failed
  const status = { idle: hint, working: "", done: messages.done, failed: failure }

  return (
    <>
      <Actions>
        <Button
          variant={isDone ? "outline" : "solid"}
          onClick={onMake}
          disabled={!isReady || outcome.step === "working"}
          aria-describedby={id}
        >
          {messages.make}
        </Button>
        {isDone && (
          <Button asChild>
            <a href={outcome.made.url} download={outcome.made.name}>
              {messages.download}
            </a>
          </Button>
        )}
      </Actions>
      <Status id={id}>{status[outcome.step]}</Status>
      {outcome.step === "working" && (
        <Progress label={messages.making} value={Math.round(outcome.share * 100)} />
      )}
    </>
  )
}
