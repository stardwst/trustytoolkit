import { Button } from "@trustytoolkit/design-system/button"
import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { Choice } from "@trustytoolkit/design-system/choice"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { DownloadLink, Downloads } from "@trustytoolkit/image/batch/Downloads"
import type { Made } from "@trustytoolkit/image/batch/protocol"
import {
  downloadsOf,
  finished,
  isChecking,
  isFailed,
  isFinished,
  waiting,
} from "@trustytoolkit/image/batch/state"
import { useBatch } from "@trustytoolkit/image/batch/useBatch"
import { rename } from "@trustytoolkit/image/names"
import { offered } from "@trustytoolkit/image/neighbors"
import type { Size } from "@trustytoolkit/image/pixels"
import { refusal } from "@trustytoolkit/image/refusal"
import { dimensions } from "@trustytoolkit/image/words"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"
import { useId, useMemo, useState } from "react"

import {
  initial,
  isEnlarged,
  isPercent,
  isPixels,
  isStretched,
  isTooLarge,
  lock,
  shown,
  sizeFor,
  type Settings,
  type Side,
} from "./size.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

const takes = ["jpeg", "png", "webp"] as const

const nameOf = (file: File, { format: type, width, height }: Made): string =>
  rename(file.name, `${width}x${height}`, type)

const sides = ["width", "height"] as const

export const ResizeImage = ({ locale, messages }: Props) => {
  const { state, list, retry, change, make } = useBatch<Size, Made>({ takes, start })
  const [settings, setSettings] = useState<Settings>(initial)
  const { files, checked, stalled, refusals, results, working } = state
  const active = files.length > 0
  const checking = isChecking(state)
  const failed = !working && [...results.values()].some(isFailed)
  const hint = useId()

  /** What each checked image is now, and what the settings make of it. */
  const plans = files.flatMap((file) => {
    const before = checked.get(file)
    return before ? [{ file, before, after: sizeFor(settings, before) }] : []
  })
  const originals = plans.map(({ before }) => before)
  const planned = plans.length > 0 && plans.every(({ after }) => after !== undefined)
  const tooLarge = plans.find(({ after }) => after && isTooLarge(after))
  const made = useMemo(() => downloadsOf(state, nameOf), [state])
  const downloads = useMemo(() => (isFinished(state) ? [...made.values()] : []), [state, made])

  const sizeOf = (file: File): Size => {
    const size = plans.find((plan) => plan.file === file)?.after
    if (size === undefined) throw new Error("The image has no new size.")
    return size
  }

  const set = (next: Settings) => {
    setSettings(next)
    change()
  }

  const notices = [
    plans.some(({ before, after }) => after && isEnlarged(before, after)) && messages.enlarged,
    plans.some(({ before, after }) => after && isStretched(before, after)) && messages.stretched,
    finished(state).some(({ result }) => result.dimmed) && messages.dimmed,
    finished(state).some(({ result }) => result.reduced) && messages.reduced,
    finished(state).some(({ result }) => result.adjusted) && messages.adjusted,
  ].filter((notice) => notice !== false)

  const isVeiled = finished(state).some(({ result }) => result.veiled)

  const detail = (file: File) => {
    const plan = plans.find((other) => other.file === file)
    const result = results.get(file)
    const download = made.get(file)
    // The line is there before the size is known, so that nothing below it moves.
    if (plan === undefined) return <p className="text-sm text-muted">{"\u00A0"}</p>
    if (result !== undefined && isFailed(result)) {
      return <p className="text-sm font-medium text-danger">{messages.failures[result.failed]}</p>
    }
    if (result === undefined) {
      const before = dimensions(plan.before)
      const text = plan.after
        ? format(messages.planned, { before, after: dimensions(plan.after) })
        : format(messages.now, { dimensions: before })
      return <p className="text-sm text-muted">{text}</p>
    }
    return (
      <div className="flex flex-col items-start text-sm">
        <p className="font-medium">
          {format(messages.result, {
            dimensions: dimensions(result),
            size: fileSize(result.blob.size, locale),
          })}
        </p>
        {result.renewed && <p>{messages.renewed}</p>}
        {files.length > 1 && download && <DownloadLink file={download} messages={messages} />}
      </div>
    )
  }

  const status = () => {
    if (checking) return messages.checking
    if (stalled) return messages.unloaded
    if (tooLarge) return format(messages.large, { file: tooLarge.file.name })
    if (active && !planned && settings.unit === "pixels") {
      return settings.locked ? messages.empty : messages.emptyBoth
    }
    if (failed) return messages.failed
    if (downloads.length > 0) return files.length === 1 ? messages.doneSingle : messages.done
    return ""
  }

  const sideField = (side: Side) => {
    const value = shown(settings, side, originals)
    return (
      <Field
        key={side}
        label={messages[side]}
        error={messages.errors.pixels}
        invalid={settings[side] !== "" && value === settings[side] && !isPixels(value)}
        className="min-w-0 flex-1"
      >
        <Input
          inputMode="numeric"
          autoComplete="off"
          placeholder={
            settings.locked && settings.side !== side && settings[settings.side] !== ""
              ? messages.auto
              : undefined
          }
          value={value}
          onChange={({ target }) => set({ ...settings, side, [side]: target.value })}
        />
      </Field>
    )
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          offers={offered(takes)}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          messages={{
            ...messages.files,
            summary: files.length === 1 ? messages.files.single : messages.files.multiple,
            reasons: { FILE_EXISTS: messages.files.exists },
          }}
          problems={refusals.map(({ file, problem, found }) =>
            refusal({ file, known: found }, messages.neighbors, messages.problems[problem], locale),
          )}
          detail={detail}
        />
        {active && (
          <>
            <Choice
              label={messages.unit.label}
              items={[
                { value: "pixels", label: messages.unit.pixels },
                { value: "percent", label: messages.unit.percent },
              ]}
              value={settings.unit}
              onValueChange={({ value }) =>
                set({ ...settings, unit: value === "percent" ? "percent" : "pixels" })
              }
            />
            {settings.unit === "percent" ? (
              <Field
                label={messages.percent}
                error={messages.errors.percent}
                invalid={!isPercent(settings.percent)}
              >
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  value={settings.percent}
                  onChange={({ target }) => set({ ...settings, percent: target.value })}
                />
              </Field>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-start gap-3">{sides.map(sideField)}</div>
                <Checkbox
                  className="self-start"
                  checked={settings.locked}
                  // Unlocking keeps the side that was worked out, which takes a checked image.
                  disabled={checking}
                  onCheckedChange={({ checked: locked }) =>
                    set(lock(settings, locked === true, originals))
                  }
                >
                  {messages.locked}
                </Checkbox>
              </div>
            )}
            <Notices messages={notices}>
              {isVeiled && (
                <LinkedText
                  message={messages.veiled}
                  values={{}}
                  href={[localePath(locale, "webp-to-png")]}
                  newTab={messages.neighbors.newTab}
                />
              )}
            </Notices>
            <Actions>
              {stalled && <Button onClick={retry}>{messages.retry}</Button>}
              <Button
                variant={downloads.length > 0 || stalled ? "outline" : "solid"}
                onClick={() => make(sizeOf)}
                disabled={
                  !planned ||
                  tooLarge !== undefined ||
                  checking ||
                  stalled ||
                  working ||
                  waiting(state).length === 0
                }
                aria-describedby={hint}
              >
                {messages.resize}
              </Button>
              <Downloads files={downloads} archive="resized-images.zip" messages={messages} />
            </Actions>
          </>
        )}
        <Status id={hint}>{status()}</Status>
        {working && (
          <Progress
            label={messages.resizing}
            value={files.length === 1 ? null : Math.round((results.size / files.length) * 100)}
          />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
