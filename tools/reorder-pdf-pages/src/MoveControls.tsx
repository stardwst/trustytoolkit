import { Button } from "@trustytoolkit/design-system/button"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { Actions } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { useRef, useState, type SyntheticEvent } from "react"

import type { Messages } from "./tool.ts"

type Props = {
  count: number
  /** Whether there are pages to move. */
  isReady: boolean
  /** How many steps can be taken back. */
  steps: number
  messages: Messages["move"]
  onStep: (places: number) => void
  onPlace: (place: number) => void
  onReverse: () => void
  onUndo: () => void
}

/** Moves the chosen pages, or all of them, without dragging. */
export const MoveControls = ({ count, isReady, steps, messages, ...props }: Props) => {
  const { onStep, onPlace, onReverse, onUndo } = props
  const [text, setText] = useState("")
  const [isWrong, setWrong] = useState(false)
  const reverse = useRef<HTMLButtonElement>(null)

  const put = (event: SyntheticEvent) => {
    event.preventDefault()
    const typed = text.normalize("NFKC").trim()
    const place = Number(typed)
    const isPlace = /^\d+$/.test(typed) && place >= 1 && place <= count
    setWrong(!isPlace)
    if (isPlace) onPlace(place)
  }

  const undo = () => {
    // The button is turned off after the last one, and focus would be lost.
    if (steps === 1) reverse.current?.focus()
    onUndo()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-center gap-4">
        <Button variant="outline" onClick={() => onStep(-1)} disabled={!isReady}>
          {messages.earlier}
        </Button>
        <Button variant="outline" onClick={() => onStep(1)} disabled={!isReady}>
          {messages.later}
        </Button>
        <form onSubmit={put} noValidate className="flex items-start gap-2">
          <Field
            label={messages.place}
            invalid={isWrong}
            error={format(messages.outside, { count })}
            className="flex-row flex-wrap items-center gap-2"
          >
            <Input
              value={text}
              onChange={({ target }) => {
                setText(target.value)
                setWrong(false)
              }}
              inputMode="numeric"
              autoComplete="off"
              className="w-20"
            />
          </Field>
          <Button type="submit" variant="outline" disabled={!isReady}>
            {messages.put}
          </Button>
        </form>
      </div>
      <Actions>
        <Button ref={reverse} variant="outline" onClick={onReverse} disabled={count < 2}>
          {messages.reverse}
        </Button>
        <Button variant="outline" onClick={undo} disabled={steps === 0}>
          {messages.undo}
        </Button>
      </Actions>
    </div>
  )
}
