import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { DownloadLink, Downloads, type Download } from "@trustytoolkit/image/batch/Downloads"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import { useId, useMemo } from "react"

import type { Finding } from "./findings.ts"
import { hasDate, rename } from "./names.ts"
import { finished, unseen, waiting } from "./state.ts"
import type { Messages } from "./tool.ts"
import { usePhotos } from "./usePhotos.ts"
import { leftOf, linesOf } from "./words.ts"
import type { Result } from "./worker.ts"

type Props = { locale: string; messages: Messages }

const downloadOf = (file: File, { blob, format: type }: Result): Download => ({
  name: rename(file.name, type),
  blob,
})

type DetailsProps = { title: string; findings: Finding[]; messages: Messages; locale: string }

const Details = ({ title, findings, messages, locale }: DetailsProps) => (
  <>
    <p className="font-medium">{title}</p>
    <ul className="list-disc pl-5 wrap-anywhere">
      {linesOf(findings, messages, locale).map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  </>
)

export const RemovePhotoMetadata = ({ locale, messages }: Props) => {
  const { state, list, retry, clean } = usePhotos()
  const { files, reports, results, refused, stalled, working } = state
  const active = files.length > 0
  const looking = !stalled && unseen(state).length > 0
  const failed = !working && [...results.values()].some((result) => "problem" in result)
  const hint = useId()

  const done = useMemo(() => finished(state), [state])
  const downloads = useMemo(() => done.map(({ file, result }) => downloadOf(file, result)), [done])

  const detail = (file: File) => {
    const result = results.get(file)
    if (result === undefined) {
      const found = reports.get(file)?.found
      if (found === undefined) return null
      return (
        <div className="text-sm">
          {found.length === 0 ? (
            <p className="font-medium">{messages.nothing}</p>
          ) : (
            <Details title={messages.found} findings={found} messages={messages} locale={locale} />
          )}
        </div>
      )
    }
    if ("problem" in result) {
      return <p className="text-sm font-medium text-danger">{messages.failures[result.problem]}</p>
    }
    const { removed, kept } = result
    return (
      <div className="flex flex-col items-start gap-1 text-sm">
        {removed.length === 0 ? (
          <p className="font-medium">{messages.unneeded}</p>
        ) : (
          <Details title={messages.gone} findings={removed} messages={messages} locale={locale} />
        )}
        <p className="font-medium">{leftOf(kept, messages, locale)}</p>
        {kept.cropped && <p>{messages.cropped}</p>}
        {kept.veiled && (
          <p>
            <LinkedText
              message={messages.veiled[result.format === "heic" ? "heic" : "webp"]}
              values={{}}
              href={[localePath(locale, result.format === "heic" ? "heic-to-jpg" : "webp-to-png")]}
              newTab={messages.newTab}
            />
          </p>
        )}
        {files.length > 1 && <DownloadLink file={downloadOf(file, result)} messages={messages} />}
      </div>
    )
  }

  const status = () => {
    if (looking) return messages.looking
    if (stalled) return messages.unloaded
    if (failed) return messages.failed
    if (done.length > 0) return files.length === 1 ? messages.doneSingle : messages.done
    return ""
  }

  const isBright = done.some(({ result }) => result.removed.some(({ type }) => type === "gain"))
  const notices = [
    ...(files.some(({ name }) => hasDate(name)) ? [messages.named] : []),
    ...(isBright ? [messages.hdr] : []),
  ]

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          accept={{
            "image/jpeg": [".jpg", ".jpeg", ".jfif", ".mpo"],
            "image/png": [".png", ".apng"],
            "image/webp": [".webp"],
            "image/heic": [".heic", ".heif", ".hif"],
          }}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          messages={{
            ...messages.files,
            summary: files.length === 1 ? messages.files.single : messages.files.multiple,
            reasons: {
              FILE_INVALID_TYPE: messages.problems.format,
              FILE_EXISTS: messages.files.exists,
            },
          }}
          problems={refused.map(({ file, problem }) =>
            format(messages.problems[problem], { file }),
          )}
          detail={detail}
        />
        {active && (
          <>
            <Notices messages={notices} />
            <Actions>
              {stalled && <Button onClick={retry}>{messages.retry}</Button>}
              <Button
                variant={done.length > 0 || stalled ? "outline" : "solid"}
                onClick={clean}
                disabled={looking || stalled || working || waiting(state).length === 0}
                aria-describedby={hint}
              >
                {messages.clean}
              </Button>
              <Downloads files={downloads} archive="clean-photos.zip" messages={messages} />
            </Actions>
          </>
        )}
        <Status id={hint}>{status()}</Status>
        {working && (
          <Progress
            label={messages.cleaning}
            value={files.length === 1 ? null : Math.round((results.size / files.length) * 100)}
          />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
