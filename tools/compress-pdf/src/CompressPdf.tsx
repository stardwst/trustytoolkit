import { Button } from "@trustytoolkit/design-system/button"
import { Choice } from "@trustytoolkit/design-system/choice"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { isLacking } from "@trustytoolkit/utils/browser"
import { format } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"
import { useEffect, useId, useReducer, useRef } from "react"

import { createClient, type Client, type Result } from "./client.ts"
import type { Strength } from "./compress.ts"
import { initial, isBusy, isClear, nameOf, reduce, savingOf } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

const strengths = ["balanced", "strong"] as const satisfies Strength[]

const isStrength = (value: string | null): value is Strength =>
  strengths.some((strength) => strength === value)

export const CompressPdf = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { file, strength, losses, checked, refusal, ready, outcome } = state
  const client = useRef<Client>(null)
  const hint = useId()

  const work = (): Client => {
    client.current ??= createClient(() => dispatch({ type: "ready" }))
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const url = outcome.step === "done" ? outcome.url : undefined
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  /** Whatever is going on is for a file or a strength that no longer counts. */
  const interrupt = () => {
    if (outcome.step === "working") work().stop()
  }

  const end = (from: File, result: Result) =>
    dispatch({
      type: "ended",
      file: from,
      result,
      ...(result.type === "compressed" && { url: URL.createObjectURL(result.blob) }),
    })

  const pick = async (next: File | undefined) => {
    if (next === file) return
    interrupt()
    dispatch({ type: "picked", file: next })
    if (next !== undefined) end(next, await work().check(next))
  }

  const choose = (value: string | null) => {
    if (!isStrength(value) || value === strength) return
    interrupt()
    dispatch({ type: "chose", strength: value })
  }

  const compress = async () => {
    if (file === undefined || isBusy(state)) return
    dispatch({ type: "started" })
    // The download may have failed before the file was looked at. What that finds comes first.
    if (!checked) {
      const found = await work().check(file)
      end(file, found)
      if (!isClear(found)) return
      dispatch({ type: "started" })
    }
    const report = (share: number) => dispatch({ type: "went", share })
    end(file, await work().compress(file, strength, report))
  }

  const status = () => {
    if (file === undefined) return ""
    if (isBusy(state) && !ready) return messages.loading
    switch (outcome.step) {
      case "checking":
        return messages.checking
      case "done":
        return format(messages.done, {
          before: fileSize(file.size, locale),
          after: fileSize(outcome.size, locale),
          saving: savingOf(file.size, outcome.size),
        })
      case "same":
        return strength === "balanced" ? messages.sameBalanced : messages.same
      case "failed":
        return isLacking("WebAssembly", "CompressionStream")
          ? messages.unsupported
          : messages.failed
      case "unloaded":
        return isLacking("WebAssembly") ? messages.unsupported : messages.unloaded
      default:
        return ""
    }
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={file !== undefined}>
        <FileUpload
          accept={{ "application/pdf": [".pdf"] }}
          maxFiles={1}
          acceptedFiles={file === undefined ? [] : [file]}
          onFileAccept={({ files }) => pick(files.at(-1))}
          messages={{
            ...messages.files,
            reasons: {
              FILE_INVALID_TYPE: messages.problems.format,
              TOO_MANY_FILES: messages.files.many,
            },
          }}
          problems={
            refusal === undefined
              ? []
              : [format(messages.problems[refusal.problem], { file: refusal.file })]
          }
        />
        {file !== undefined && (
          <>
            <Choice
              label={messages.strength.label}
              value={strength}
              onValueChange={({ value }) => choose(value)}
              items={strengths.map((value) => ({
                value,
                label: messages.strength[value],
                hint: messages.strength[`${value}Hint`],
              }))}
            />
            <Notices messages={losses.map((loss) => messages.losses[loss])} />
            <Actions>
              <Button
                variant={outcome.step === "done" ? "outline" : "solid"}
                onClick={compress}
                disabled={isBusy(state)}
                aria-describedby={hint}
              >
                {messages.compress}
              </Button>
              {outcome.step === "done" && (
                <Button asChild>
                  <a href={outcome.url} download={nameOf(file)}>
                    {messages.download}
                  </a>
                </Button>
              )}
            </Actions>
          </>
        )}
        <Status id={hint}>{status()}</Status>
        {outcome.step === "working" && ready && (
          <Progress label={messages.compressing} value={Math.round(outcome.share * 100)} />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
