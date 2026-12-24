import { Button } from "@trustytoolkit/design-system/button"
import { Choice } from "@trustytoolkit/design-system/choice"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { useId, useMemo, useState } from "react"

import { DownloadLink, Downloads, type Download } from "../batch/Downloads.tsx"
import { finished, isChecking, isFailed, waiting } from "../batch/state.ts"
import { useBatch } from "../batch/useBatch.ts"
import type { Format } from "../inspect.ts"
import { rename } from "../names.ts"
import { knownBy } from "../neighbors.ts"
import { refusal } from "../refusal.tsx"
import type { Compressed, Goal } from "./compress.ts"
import type { CompressorMessages } from "./messages.ts"
import { report } from "./report.ts"
import { goalOf, isMode, modes, type Settings } from "./settings.ts"

type Props = {
  locale: string
  messages: CompressorMessages
  formats: readonly Format[]
  /** The size limit to start with, in KB. */
  limit: string
  /** Starts the worker, which has to serve the same formats. */
  start: () => Worker
}

const endings = {
  jpeg: { "image/jpeg": [".jpg", ".jpeg", ".jfif"] },
  png: { "image/png": [".png"] },
  webp: { "image/webp": [".webp"] },
}

const downloadOf = (file: File, { blob, format: type }: Compressed): Download => ({
  name: rename(file.name, "compressed", type),
  blob,
})

export const Compressor = ({ locale, messages, formats, limit, start }: Props) => {
  const { state, list, retry, change, make } = useBatch<Goal, Compressed>(start)
  const [settings, setSettings] = useState<Settings>({ mode: "balanced", limit })
  const { files, checked, stalled, refusals, results, working } = state
  const goal = goalOf(settings)
  const active = files.length > 0
  const checking = isChecking(state)
  const failed = !working && [...results.values()].some(isFailed)
  const hint = useId()

  const downloads = useMemo(
    () => finished(state).map(({ file, result }) => downloadOf(file, result)),
    [state],
  )

  const set = (next: Partial<Settings>) => {
    setSettings({ ...settings, ...next })
    change()
  }

  const detail = (file: File) => {
    const result = results.get(file)
    const before = checked.get(file)
    if (result === undefined || before === undefined) return null
    if (isFailed(result)) {
      return <p className="text-sm font-medium text-danger">{messages.failures[result.failed]}</p>
    }
    const lines = report({ ...before, size: file.size }, result, goal, messages, locale)
    return (
      <div className="flex flex-col items-start text-sm">
        {lines.map((line) => (
          <p key={line} className={result.fits ? "font-medium" : "font-medium text-danger"}>
            {line}
          </p>
        ))}
        {files.length > 1 && <DownloadLink file={downloadOf(file, result)} messages={messages} />}
      </div>
    )
  }

  const status = () => {
    if (checking) return messages.checking
    if (stalled) return messages.unloaded
    if (failed) return messages.failed
    if (downloads.length > 0) return files.length === 1 ? messages.doneSingle : messages.done
    return ""
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          accept={Object.assign({}, ...formats.map((name) => endings[name]))}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          messages={{
            ...messages.files,
            summary: files.length === 1 ? messages.files.single : messages.files.multiple,
            reasons: {
              FILE_INVALID_TYPE: ({ name }) =>
                refusal(
                  { file: name, known: knownBy(name) },
                  messages.neighbors,
                  messages.problems.format,
                  locale,
                ),
              FILE_EXISTS: messages.files.exists,
            },
          }}
          problems={refusals.map(({ file, problem, found }) =>
            refusal({ file, known: found }, messages.neighbors, messages.problems[problem], locale),
          )}
          detail={detail}
        />
        {active && (
          <>
            <Choice
              label={messages.strength.label}
              items={modes.map((value) => {
                const { label, hint: explanation } = messages.strength[value]
                return { value, label, hint: explanation }
              })}
              value={settings.mode}
              onValueChange={({ value }) => isMode(value) && set({ mode: value })}
            />
            {settings.mode === "limit" && (
              <Field
                label={messages.limit.label}
                hint={messages.limit.hint}
                error={messages.limit.error}
                invalid={goal === undefined}
              >
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  value={settings.limit}
                  onChange={({ target }) => set({ limit: target.value })}
                />
              </Field>
            )}
            <Actions>
              {stalled && <Button onClick={retry}>{messages.retry}</Button>}
              <Button
                variant={downloads.length > 0 || stalled ? "outline" : "solid"}
                onClick={() => goal && make(() => goal)}
                disabled={
                  goal === undefined ||
                  checking ||
                  stalled ||
                  working ||
                  waiting(state).length === 0
                }
                aria-describedby={hint}
              >
                {messages.compress}
              </Button>
              <Downloads
                files={downloads}
                archive={`${messages.archive}.zip`}
                messages={messages}
              />
            </Actions>
          </>
        )}
        <Status id={hint}>{status()}</Status>
        {working && (
          <Progress
            label={messages.compressing}
            value={files.length === 1 ? null : Math.round((results.size / files.length) * 100)}
          />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
