import { Button } from "@trustytoolkit/design-system/button"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { Actions, Status } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { useEffect, useId, useMemo, useState, type RefObject } from "react"

import type { Art } from "./art.ts"
import { handwrite } from "./handwriting.ts"
import { draw, type Stroke } from "./ink.ts"
import type { Writing } from "./letters.ts"
import { Pad } from "./Pad.tsx"
import type { Messages } from "./tool.ts"

type Props = {
  ref: RefObject<HTMLDialogElement | null>
  locale: string
  messages: Messages
  onUse: (signature: Art) => void
}

/** How long the handwriting may take before the dialog says that it is waiting for it. */
const patience = 200

/**
 * Sets a name in handwriting as it is typed. While the next one is on its way, `writing` is that of
 * an earlier name, to look at: only a `current` one is the whole of this name. `waiting` is when the
 * next one takes long enough to say so.
 */
const useWriting = (name: string) => {
  const [result, setResult] = useState<{ name: string; writing: Writing | "failed" }>()
  const [late, setLate] = useState<string>()
  const current = result?.name === name

  useEffect(() => {
    if (name === "") return undefined
    let wanted = true
    const timer = setTimeout(() => setLate(name), patience)
    handwrite(name)
      .catch(() => "failed" as const)
      .then((writing) => {
        clearTimeout(timer)
        if (wanted) setResult({ name, writing })
      })
    return () => {
      wanted = false
      clearTimeout(timer)
    }
  }, [name])

  return {
    writing: name === "" ? undefined : result?.writing,
    current,
    waiting: name !== "" && !current && late === name,
  }
}

/** Where people make their signature, by drawing it or by typing their name. */
export const SignatureDialog = ({ ref, locale, messages, onUse }: Props) => {
  const { signature: texts } = messages
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [name, setName] = useState("")
  const title = useId()

  const typed = name.trim() !== ""
  const { writing, current, waiting } = useWriting(name.trim())
  const drawn = useMemo(() => draw(strokes), [strokes])
  const written = typeof writing === "object" && "art" in writing ? writing.art : undefined
  const art = typed ? written : drawn
  // What is on the pad may still be an earlier part of the name.
  const usable = typed && !current ? undefined : art

  const error = () => {
    // It would be about an earlier name.
    if (waiting) return undefined
    if (writing === "failed") return messages.unloaded
    if (writing === undefined || !("missing" in writing)) return undefined
    const letters = new Intl.ListFormat(locale).format(writing.missing.map((one) => `“${one}”`))
    return format(texts.missing, { letters })
  }

  const close = () => ref.current?.close()

  const use = () => {
    if (usable === undefined) return
    // First, as closing gives focus back to the button that opened this.
    close()
    onUse(usable)
    setStrokes([])
    setName("")
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={title}
      tabIndex={-1}
      className="m-auto w-[94%] max-w-xl border border-line bg-surface p-4 text-ink backdrop:bg-ink/35 sm:p-7"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          use()
        }}
      >
        <h2 id={title} className="text-2xl font-semibold">
          {texts.title}
        </h2>
        <div className="flex flex-col gap-1">
          <Pad
            label={texts.pad}
            prompt={texts.prompt}
            art={art}
            typed={typed}
            onStart={() => setName("")}
            onStroke={(stroke) => setStrokes((all) => [...all, stroke])}
          />
          <div className="flex justify-end gap-2">
            {[
              { label: texts.undo, onClick: () => setStrokes((all) => all.slice(0, -1)) },
              { label: texts.clear, onClick: () => setStrokes([]) },
            ].map(({ label, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                disabled={typed || strokes.length === 0}
                className="min-h-11 cursor-pointer px-3 text-accent hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <Field label={texts.type} error={error()} invalid={error() !== undefined}>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={80}
          />
        </Field>
        <Status>{waiting ? texts.loading : ""}</Status>
        <Actions>
          <Button variant="outline" onClick={close}>
            {texts.cancel}
          </Button>
          <Button type="submit" disabled={usable === undefined}>
            {texts.use}
          </Button>
        </Actions>
      </form>
    </dialog>
  )
}
