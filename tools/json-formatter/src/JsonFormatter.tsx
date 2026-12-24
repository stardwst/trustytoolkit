import { Button } from "@trustytoolkit/design-system/button"
import { Choice } from "@trustytoolkit/design-system/choice"
import { useDrop } from "@trustytoolkit/design-system/drop"
import { confidential, Field, literal, Textarea } from "@trustytoolkit/design-system/field"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Select } from "@trustytoolkit/design-system/select"
import { useSettled } from "@trustytoolkit/design-system/timing"
import { useResultArea, useReturn, useTyped } from "@trustytoolkit/design-system/typed"
import { Actions, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { isLong, joinedWith } from "@trustytoolkit/utils/paste"
import { save } from "@trustytoolkit/utils/save"
import { fileSize } from "@trustytoolkit/utils/size"
import { useCallback, useId, useMemo, useState, type ClipboardEvent } from "react"

import { Fault, locate, Notice, sentenceOf } from "./Fault.tsx"
import { largest as largestResult } from "./format.ts"
import type { Messages } from "./tool.ts"
import { useResult } from "./useResult.ts"

type Props = { locale: string; messages: Messages }

const styles = ["format", "minify"] as const

const indents = { two: "  ", four: "    ", tab: "\t" } as const

type Indent = keyof typeof indents

const isIndent = (value: string | undefined): value is Indent =>
  value !== undefined && value in indents

const largest = 100_000_000

/** A file, or a long pasted text that is listed like one. The text stays, as a file can't hold it all. */
type Given = { file: File; text?: string }

const nameOf = (file: File | undefined, suffix: string): string =>
  file === undefined ? `${suffix}.json` : `${file.name.replace(/\.[^.]*$/, "")}-${suffix}.json`

export const JsonFormatter = ({ locale, messages }: Props) => {
  const id = useId()
  const { area, text, setText, empty } = useTyped()
  const resultArea = useResultArea()
  const [given, setGiven] = useState<Given>()
  /** Why a dropped file wasn't taken. */
  const [refusal, setRefusal] = useState<string>()
  const [style, setStyle] = useState<(typeof styles)[number]>("format")
  const [indent, setIndent] = useState<Indent>("two")
  const [copy, setCopy] = useState<{ from: Blob; problem?: true }>()

  const file = given?.file
  const task = useMemo(
    () => ({
      input: {
        source: given?.text ?? given?.file ?? text,
        indent: style === "format" ? indents[indent] : undefined,
      },
      bulk: given !== undefined,
    }),
    [given, text, style, indent],
  )
  const { result, working, slow, failed, retry } = useResult(task)

  useReturn(
    useCallback(() => {
      setGiven(undefined)
      setRefusal(undefined)
      setCopy(undefined)
    }, []),
  )

  const tooLarge = format(messages.files.large, { limit: fileSize(largest, locale) })
  useDrop(
    file === undefined && text !== "",
    useCallback(
      ([first, ...others]: File[]) => {
        if (first === undefined) return
        const problem =
          others.length > 0 ? messages.files.many : first.size > largest ? tooLarge : undefined
        setRefusal(problem && format(problem, { file: first.name }))
        if (problem === undefined) setGiven({ file: first })
      },
      [messages, tooLarge],
    ),
  )

  const made = result.type === "made" ? result : undefined
  const fault = result.type === "broken" ? result : undefined
  const sentence = fault && sentenceOf(fault, locale, messages)
  const verdict =
    made &&
    format(messages.valid, {
      before: fileSize(made.sizes.before, locale),
      after: fileSize(made.sizes.after, locale),
    })
  const repeated = made?.repeated && locate(made.repeated, messages.repeated, locale, messages)
  const marked = made?.marked === true ? messages.marked : undefined
  const huge =
    result.type === "huge"
      ? format(messages.huge, { limit: new Intl.NumberFormat(locale).format(largestResult) })
      : undefined
  const summary = useSettled(
    [sentence, huge, verdict, marked, repeated].filter((part) => part !== undefined).join(" "),
  )

  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const all = joinedWith(event.currentTarget, event.clipboardData.getData("text/plain"))
    if (!isLong(all)) return
    event.preventDefault()
    setGiven({ file: new File([all], messages.pasted), text: all })
  }

  const clear = () => {
    empty()
    setRefusal(undefined)
    area.current?.focus()
  }

  const goToFault = () => {
    if (area.current === null || fault === undefined) return
    area.current.setSelectionRange(fault.offset, fault.offset + fault.place.mark.length)
    area.current.focus()
  }

  const copyAll = async () => {
    if (made === undefined) return
    try {
      await navigator.clipboard.writeText(made.whole ? made.preview : await made.blob.text())
      setCopy({ from: made.blob })
    } catch {
      setCopy({ from: made.blob, problem: true })
    }
  }

  return (
    <LocaleProvider locale={locale}>
      {/* There is nothing to choose first, so the text has the illustration's place from the start. */}
      <Workspace active>
        {/* It stays there below a file, so that the text is back when the file is taken away. */}
        <Field
          label={messages.text}
          invalid={fault !== undefined && file === undefined}
          className={file && "hidden"}
        >
          {/* React doesn't hold the text, as it would write all of it back with every letter. */}
          <Textarea
            {...confidential}
            {...literal}
            ref={area}
            dir="ltr"
            aria-describedby={fault && `${id}-fault`}
            placeholder={messages.placeholder}
            className="h-[clamp(9rem,28svh,18rem)] font-mono text-sm"
            onPaste={paste}
            onChange={({ target }) => {
              setText(target.value)
              setRefusal(undefined)
            }}
          />
        </Field>
        {refusal && <output className="text-sm font-medium text-danger">{refusal}</output>}
        {(text === "" || file !== undefined) && (
          <FileUpload
            maxFiles={1}
            maxFileSize={largest}
            acceptedFiles={file === undefined ? [] : [file]}
            onFileAccept={({ files }) => {
              const chosen = files.at(-1)
              setGiven(chosen && { file: chosen })
            }}
            messages={{
              ...messages.files,
              reasons: {
                FILE_TOO_LARGE: tooLarge,
                TOO_MANY_FILES: messages.files.many,
              },
            }}
            problems={result.type === "unreadable" ? [messages.unreadable[result.problem]] : []}
          />
        )}
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Choice
            className="gap-1"
            label={messages.style.label}
            items={styles.map((value) => ({ value, label: messages.style[value] }))}
            value={style}
            onValueChange={({ value }) =>
              setStyle(styles.find((known) => known === value) ?? style)
            }
          />
          <Select
            label={messages.indent.label}
            disabled={style === "minify"}
            items={Object.keys(indents)
              .filter(isIndent)
              .map((value) => ({ value, label: messages.indent[value] }))}
            value={[indent]}
            onValueChange={({ value: [next] }) => isIndent(next) && setIndent(next)}
          />
        </div>
        {fault && sentence && (
          <Fault id={`${id}-fault`} place={fault.place} sentence={sentence}>
            {file === undefined && (
              <Button variant="outline" className="self-start" onClick={goToFault}>
                {messages.go}
              </Button>
            )}
          </Fault>
        )}
        {huge && <p className="font-medium text-danger">{huge}</p>}
        {verdict && (
          <p className="text-center text-muted">
            {verdict} {marked}
          </p>
        )}
        {made?.repeated && repeated && <Notice place={made.repeated} sentence={repeated} />}
        <output className="sr-only">{summary}</output>
        <Status>{failed ? messages.failed : slow && messages.working}</Status>
        <Field label={messages.result}>
          <Textarea
            {...confidential}
            {...literal}
            ref={resultArea}
            readOnly
            dir="ltr"
            wrap={made && style === "format" ? "off" : "soft"}
            placeholder={fault ? messages.none : messages.empty}
            value={made?.preview ?? ""}
            className="h-[clamp(9rem,34svh,22rem)] font-mono text-sm"
          />
        </Field>
        {made?.whole === false && <Status>{messages.beginning}</Status>}
        <Actions>
          {failed && <Button onClick={retry}>{messages.retry}</Button>}
          <Button disabled={made === undefined || working} onClick={copyAll}>
            {messages.copy}
          </Button>
          <Button
            variant="outline"
            disabled={made === undefined || working}
            onClick={() =>
              made && save(made.blob, nameOf(file, style === "format" ? "formatted" : "minified"))
            }
          >
            {messages.download}
          </Button>
          {file === undefined && (
            <Button variant="outline" disabled={text === ""} onClick={clear}>
              {messages.clear}
            </Button>
          )}
        </Actions>
        <Status>
          {copy !== undefined &&
            copy.from === made?.blob &&
            (copy.problem ? messages.blocked : messages.copied)}
        </Status>
      </Workspace>
    </LocaleProvider>
  )
}
