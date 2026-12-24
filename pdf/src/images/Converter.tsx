import { Button } from "@trustytoolkit/design-system/button"
import { Choice } from "@trustytoolkit/design-system/choice"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { format as fill } from "@trustytoolkit/utils/i18n"
import { useEffect, useEffectEvent, useId, useReducer, useRef, useState } from "react"

import { LoadAgain } from "../pages/LoadAgain.tsx"
import { assets } from "../reader/assets.ts"
import { createClient, Failure, type Client, type Reason } from "./client.ts"
import type { ImageMessages } from "./messages.ts"
import { pageName, zipName } from "./names.ts"
import { Pages } from "./Pages.tsx"
import type { Result } from "./protocol.ts"
import type { Quality } from "./resolution.ts"
import type { Background, Format, Settings } from "./settings.ts"
import { initial, isChecking, reduce, type Outcome } from "./state.ts"

type Props = { locale: string; messages: ImageMessages; format: Format }

const qualities: readonly Quality[] = ["normal", "high"]
const backgrounds: readonly Background[] = ["white", "transparent"]

const publish = ({ pictures, zip }: Result): Outcome => ({
  step: "done",
  pages: pictures.map(({ image, thumbnail }) => ({
    image: URL.createObjectURL(image),
    thumbnail: URL.createObjectURL(thumbnail),
  })),
  reduced: pictures.some(({ reduced }) => reduced),
  ...(zip && { zip: URL.createObjectURL(zip) }),
})

/** Lets the browser forget the images of a result that is gone. */
const withdraw = (outcome: Outcome) => {
  if (outcome.step !== "done") return
  const urls = outcome.pages.flatMap(({ image, thumbnail }) => [image, thumbnail])
  ;[...urls, outcome.zip ?? ""].forEach((url) => URL.revokeObjectURL(url))
}

const reasonOf = (error: unknown) => (error instanceof Failure ? error.reason : undefined)

const count = (texts: { single: string; multiple: string }, number: number) =>
  fill(number === 1 ? texts.single : texts.multiple, { count: number })

/** Turns the pages of a PDF into images. */
export const Converter = ({ locale, messages, format }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { file, pages, stalled, refusal, settings, outcome } = state
  const { quality, background } = settings
  const active = file !== undefined
  const converting = outcome.step === "converting"
  const client = useRef<Client>(null)
  const [isWaiting, setIsWaiting] = useState(false)
  const hint = useId()

  const work = (): Client => {
    client.current ??= createClient(format, setIsWaiting)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])
  useEffect(() => () => withdraw(outcome), [outcome])

  const look = async (next: File) => {
    try {
      dispatch({ type: "checked", file: next, check: await work().check(next) })
    } catch (error) {
      if (reasonOf(error) === "unloaded") dispatch({ type: "stalled", file: next })
      else dispatch({ type: "checked", file: next, check: { problem: "unread" } })
    }
  }

  const pick = async (next: File | undefined) => {
    if (next === file) return
    // Whatever is going on is about the old file.
    if (converting || isChecking(state)) work().stop()
    dispatch({ type: "picked", file: next })
    if (next !== undefined) await look(next)
  }

  const retry = async () => {
    if (file === undefined) return
    dispatch({ type: "retried" })
    await look(file)
  }

  const set = (next: Partial<Settings>) => {
    if (converting) work().stop()
    dispatch({ type: "set", settings: { ...settings, ...next } })
  }

  const convert = async () => {
    if (file === undefined || converting) return
    dispatch({ type: "started" })
    const result = await work()
      .convert(file, settings, (share) =>
        dispatch({ type: "went", outcome: { step: "converting", share } }),
      )
      .then(publish)
      .catch((error: unknown): Outcome => ({ step: "failed", reason: reasonOf(error) }))
    dispatch({ type: "went", outcome: result })
  }

  // Goes on by itself once everything is there, like the pages in other tools.
  const goOn = useEffectEvent(convert)
  const isMissing = outcome.step === "failed" && outcome.reason === "missing"
  useEffect(() => {
    let isCurrent = isMissing
    if (isCurrent) {
      void assets.whole().then(() => {
        if (isCurrent) void goOn()
      })
    }
    return () => {
      isCurrent = false
    }
  }, [isMissing])

  const failed = (reason: Reason) => {
    if (reason === undefined) return messages.failed
    if (reason === "missing") return messages.missing
    if (reason === "unloaded") return messages.unloaded
    if (reason === "unsupported") return messages.unsupported
    return fill(messages.undrawable, { page: reason.page })
  }

  const status = () => {
    if (isChecking(state)) return messages.checking
    if (stalled) return messages.unloaded
    if (converting && isWaiting) return messages.loading
    if (outcome.step === "done") return count(messages.done, outcome.pages.length)
    if (outcome.step === "failed") return failed(outcome.reason)
    return ""
  }

  const download = () => {
    if (file === undefined || outcome.step !== "done") return undefined
    const { zip, pages: images } = outcome
    return zip === undefined
      ? {
          href: images[0]?.image,
          name: pageName(file.name, { page: 1, count: 1, format }),
          label: messages.download,
        }
      : { href: zip, name: zipName(file.name), label: messages.downloadAll }
  }
  const result = download()

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          accept={{ "application/pdf": [".pdf"] }}
          maxFiles={1}
          acceptedFiles={file ? [file] : []}
          onFileAccept={({ files: [next] }) => void pick(next)}
          messages={{
            ...messages.files,
            // Its line is there from the start. If it came later, it would push away the choices below
            // just as somebody picks one.
            summary: pages === undefined ? "\u00A0" : count(messages.count, pages),
            reasons: {
              FILE_INVALID_TYPE: messages.problems.format,
              TOO_MANY_FILES: messages.files.many,
            },
          }}
          problems={refusal && [fill(messages.problems[refusal.problem], { file: refusal.file })]}
        />
        {active && (
          <>
            <Choice
              label={messages.quality.label}
              items={qualities.map((value) => ({ value, ...messages.quality[value] }))}
              value={quality}
              onValueChange={({ value }) =>
                set({ quality: qualities.find((other) => other === value) ?? quality })
              }
            />
            {messages.background && (
              <Choice
                label={messages.background.label}
                items={backgrounds.flatMap((value) =>
                  messages.background ? [{ value, ...messages.background[value] }] : [],
                )}
                value={background}
                onValueChange={({ value }) =>
                  set({ background: backgrounds.find((other) => other === value) ?? background })
                }
              />
            )}
            {messages.advice && <p className="text-sm text-muted">{messages.advice}</p>}
            <Actions>
              {stalled && <Button onClick={retry}>{messages.retry}</Button>}
              <Button
                variant={result || stalled ? "outline" : "solid"}
                onClick={convert}
                disabled={pages === undefined || converting}
                aria-describedby={hint}
              >
                {messages.convert}
              </Button>
              {result && (
                <Button asChild>
                  <a href={result.href} download={result.name}>
                    {result.label}
                  </a>
                </Button>
              )}
            </Actions>
          </>
        )}
        <Status id={hint}>{status()}</Status>
        {active && <LoadAgain messages={messages} />}
        {converting && (
          <Progress label={messages.converting} value={Math.round(outcome.share * 100)} />
        )}
        <Notices messages={outcome.step === "done" && outcome.reduced ? [messages.reduced] : []} />
        {file && outcome.step === "done" && outcome.pages.length > 1 && (
          <Pages
            messages={messages}
            file={file.name}
            pages={outcome.pages}
            format={format}
            isTransparent={background === "transparent"}
          />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
