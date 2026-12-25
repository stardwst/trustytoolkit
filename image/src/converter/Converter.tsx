import { Button } from "@trustytoolkit/design-system/button"
import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { isLacking, type Part } from "@trustytoolkit/utils/browser"
import { format } from "@trustytoolkit/utils/i18n"
import { save } from "@trustytoolkit/utils/save"
import { useEffect, useReducer, useRef, useState } from "react"

import { About } from "../About.tsx"
import { kindsOf, offered, type Known } from "../neighbors.ts"
import { refusal } from "../refusal.tsx"
import { createClient, type Client } from "./client.ts"
import { DownloadLink } from "./download.tsx"
import type { ConverterMessages } from "./messages.ts"
import type { Conversion } from "./protocol.ts"
import {
  currentOf,
  entriesOf,
  filesWith,
  hasDetails,
  initial,
  isConverting,
  lossesOf,
  reduce,
} from "./state.ts"

type Props = {
  locale: string
  messages: ConverterMessages
  /** The kind of picture that it converts, whatever a file is called. */
  takes: Known
  /** What the results' names end in. */
  extension: string
  /** What the conversion can't do without. */
  needs: readonly Part[]
  /** Starts the worker with the tool's own conversion. */
  start: () => Worker
}

/** Converts each file as soon as it is added, and offers the results one by one or together. */
export const Converter = ({ locale, messages, takes, extension, needs, start }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const [detailed, setDetailed] = useState(false)
  const { files, refusals, results, zip } = state
  const client = useRef<Client>(null)
  const jobs = useRef(new Map<File, AbortController>())
  const packing = useRef<AbortController>(null)

  const work = (): Client => {
    client.current ??= createClient(start)
    return client.current
  }

  useEffect(() => {
    const running = jobs.current
    return () => {
      running.forEach((job) => job.abort())
      packing.current?.abort()
    }
  }, [])

  /** `refused` is what is wrong with the file at first sight. */
  const convert = async (file: File, refused: Conversion | undefined) => {
    const signal = jobs.current.get(file)?.signal
    // It was taken off the list.
    if (signal === undefined) return
    const conversion =
      refused ??
      (await work()
        .convert(file, signal)
        .catch(() => undefined))
    if (conversion === undefined) return
    jobs.current.delete(file)
    dispatch({ type: "converted", file, conversion })
  }

  const refusedAs = (found: Known | "unread" | undefined): Conversion | undefined => {
    if (found === takes) return undefined
    return found === "unread" ? { problem: "unread" } : { problem: "format", found }
  }

  const begin = async (added: File[]) => {
    if (added.length === 0) return
    added.forEach((file) => jobs.current.set(file, new AbortController()))
    const close = work().open()
    const kinds = await kindsOf(added)
    added.forEach((file, index) => void convert(file, refusedAs(kinds[index])))
    close()
  }

  const list = (next: File[]) => {
    packing.current?.abort()
    files
      .filter((file) => !next.includes(file))
      .forEach((file) => {
        jobs.current.get(file)?.abort()
        jobs.current.delete(file)
      })
    dispatch({ type: "listed", files: next })
    void begin(next.filter((file) => !files.includes(file)))
  }

  const converting = isConverting(state)
  const current = currentOf(state)
  // A text that doesn't name the file is the same for each, so it is said once.
  const notices = new Set(
    lossesOf(state).flatMap((loss) => {
      const text = messages.losses[loss]
      return text ? filesWith(state, loss).map((file) => format(text, { file })) : []
    }),
  )
  const named = entriesOf(state, extension, detailed)
  const entries = [...named.values()].flat()
  const [first] = entries

  const saveAll = async () => {
    const job = new AbortController()
    packing.current = job
    dispatch({ type: "zip", step: "packing" })
    try {
      save(await work().zip(entries, job.signal), `${messages.archive}.zip`)
      dispatch({ type: "zip", step: "idle" })
    } catch {
      if (!job.signal.aborted) dispatch({ type: "zip", step: "failed" })
    }
  }

  const status = () => {
    if (converting || first === undefined) return ""
    if (zip === "packing") return messages.packing
    if (zip === "failed") return messages.unpacked
    return entries.length === 1
      ? messages.done
      : format(messages.allDone, { count: entries.length })
  }

  const detail = (file: File) => {
    // For a single file, the bar below says that it is being converted. If its row did too, it would
    // get smaller once that is over, and what is below would move.
    if (files.length === 1 && !results.has(file)) return undefined
    if (!results.has(file)) {
      return (
        // As tall as the link that takes its place.
        <span className="inline-flex min-h-6 items-center text-sm text-muted">
          {file === current ? messages.converting : messages.waiting}
        </span>
      )
    }
    // A single result has the main button.
    if (files.length === 1 && entries.length === 1) return undefined
    return named
      .get(file)
      ?.map((entry) => (
        <DownloadLink
          key={entry.name}
          entry={entry}
          label={format(messages.downloadFile, { file: entry.name })}
        />
      ))
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={files.length > 0}>
        <FileUpload
          offers={offered([takes])}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          messages={{
            ...messages.files,
            summary: files.length === 1 ? messages.files.single : messages.files.multiple,
            reasons: { FILE_EXISTS: messages.files.exists },
          }}
          problems={refusals.map(({ file, problem, found }) =>
            refusal(
              { file, known: found },
              messages.neighbors,
              problem === "failed" && isLacking(...needs)
                ? messages.unsupported
                : (messages.problems[problem] ?? messages.problems.damaged),
              locale,
            ),
          )}
          detail={detail}
        />
        {files.length === 0 && (
          <About about={messages.about} newTab={messages.neighbors.newTab} locale={locale} />
        )}
        {messages.keepDetails && hasDetails(state) && (
          <Checkbox
            checked={detailed}
            disabled={zip === "packing"}
            onCheckedChange={({ checked }) => setDetailed(checked === true)}
          >
            {messages.keepDetails}
          </Checkbox>
        )}
        {/* Below the choice, as these come while somebody may be about to change it. */}
        <Notices messages={[...notices]} />
        {converting && (
          <Progress
            label={messages.converting}
            // How far a single file is can't be told.
            value={files.length === 1 ? null : Math.round((results.size / files.length) * 100)}
          />
        )}
        {!converting && first && (
          <Actions>
            {entries.length === 1 ? (
              <DownloadLink entry={first} label={messages.download} main />
            ) : (
              <Button onClick={saveAll} disabled={zip === "packing"}>
                {messages.downloadAll}
              </Button>
            )}
          </Actions>
        )}
        <Status>{status()}</Status>
        {/* The list shows which file is being converted. This says it to screen readers, and is
            always there, as they miss what a region has when it first appears. */}
        <output className="sr-only">
          {current && format(messages.convertingFile, { file: current.name })}
        </output>
      </Workspace>
    </LocaleProvider>
  )
}
