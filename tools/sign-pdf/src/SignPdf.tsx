import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { LoadAgain } from "@trustytoolkit/pdf/pages/LoadAgain"
import { format } from "@trustytoolkit/utils/i18n"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useId, useReducer, useRef, useState } from "react"

import type { Art, Box, Point } from "./art.ts"
import { formatOf, writeDate, type DateFormat } from "./dates.ts"
import { handwrite } from "./handwriting.ts"
import { nameOf } from "./lines.ts"
import { MarkControls } from "./MarkControls.tsx"
import { MarkView } from "./MarkView.tsx"
import { PageNav } from "./PageNav.tsx"
import { PageView } from "./PageView.tsx"
import type { Drawing } from "./pdf.ts"
import {
  clearOf,
  lineNear,
  matrixOf,
  onSheet,
  placeAt,
  sizeOf,
  type Kind,
  type Sheet,
} from "./placement.ts"
import { SignatureDialog } from "./SignatureDialog.tsx"
import {
  hiddenAmong,
  initial,
  nameOfResult,
  numberOf,
  pagesWith,
  reduce,
  type Action,
  type Mark,
  type Outcome,
  type Paper,
  type Refusal,
} from "./state.ts"
import type { Messages } from "./tool.ts"
import type { Viewer } from "./viewer.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type Props = { locale: string; messages: Messages }

/** Nothing can be said about a file if the tool's own code didn't come. */
const explain = (error: unknown) => (error instanceof Unloaded ? "unloaded" : "unread")

/** Opens a PDF to look at. pdf.js, which is big, is loaded with the first one. */
const view = async (
  file: File,
  onWaiting: (isWaiting: boolean) => void,
): Promise<Viewer | "damaged" | "unread"> => {
  const { isDamage, open } = await import("./viewer.ts").catch(() => {
    throw new Unloaded("The viewer didn't load.")
  })
  return open(file, onWaiting).catch((error: unknown) => {
    if (error instanceof Unloaded) throw error
    return isDamage(error) ? "damaged" : "unread"
  })
}

/** The size and the text of the page that is shown, once they are known. */
const useSheet = (paper: Paper | undefined, page: number): Sheet | undefined => {
  const file = paper?.file
  const viewer = paper?.viewer
  const [found, setFound] = useState<{ file?: File; page: number; sheet: Sheet }>()

  useEffect(() => {
    let current = true
    viewer
      ?.sheet(page, (sheet) => {
        if (current) setFound({ file, page, sheet })
      })
      // The page itself says that it can't be shown.
      .catch(() => {})
    return () => {
      current = false
    }
  }, [file, viewer, page])

  return found?.file === file && found?.page === page ? found.sheet : undefined
}

/** The height of the buttons that stay at the bottom of the screen. */
const bar = 120

/** The middle of the part of the page that can be seen, from 0 to 1 across and down. */
const middleOf = (frame: HTMLElement): Point => {
  const { top, bottom, height } = frame.getBoundingClientRect()
  const from = Math.max(top, 0)
  const to = Math.min(bottom, window.innerHeight - bar)
  return [0.5, from < to ? ((from + to) / 2 - top) / height : 0.5]
}

export const SignPdf = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { paper, refusal, stalled, page, marks, selected, signature, outcome } = state
  const viewer = paper?.viewer
  const sheet = useSheet(paper, page)
  const [unloaded, setUnloaded] = useState(false)
  const [said, setSaid] = useState("")
  /** The file with a page that has waited a while for something. */
  const [waiting, setWaiting] = useState<File>()

  const client = useRef<Client<Jobs>>(null)
  const chosen = useRef<File>(undefined)
  const count = useRef(0)
  const dateFormat = useRef<DateFormat>(undefined)
  /** The mark that takes over focus once it is on the page. */
  const fresh = useRef<number>(null)
  const frame = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const adder = useRef<HTMLButtonElement>(null)
  const hint = useId()
  const status = useId()

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [client])
  useEffect(() => {
    if (viewer === undefined) return undefined
    return () => viewer.close()
  }, [viewer])

  const url = outcome.step === "done" ? outcome.url : undefined
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  /** A change makes the result that is on its way outdated. */
  const change = (action: Action) => {
    if (outcome.step === "signing") work().stop()
    dispatch(action)
  }

  const turnDown = (file: File, problem: Refusal["problem"] | "unloaded") =>
    dispatch(
      problem === "unloaded" ? { type: "stalled", file } : { type: "refused", file, problem },
    )

  const choose = async (file: File | undefined) => {
    chosen.current = file
    client.current?.stop()
    dispatch({ type: "chosen", file })
    if (file === undefined) return
    // Whatever the check says, so that the server is asked for the same. Not without a connection, as
    // some browsers never load a script again that didn't come.
    const opening = work()
      .loaded()
      .then(() => view(file, (isWaiting) => setWaiting(isWaiting ? file : undefined)))
      .catch(explain)
    const drop = () => void opening.then((opened) => typeof opened === "string" || opened.close())
    const check = await work()
      .run("check", file)
      .catch((error: unknown) => ({ problem: explain(error) }) as const)
    if (chosen.current !== file || "problem" in check) drop()
    if (chosen.current !== file) return
    if ("problem" in check) {
      turnDown(file, check.problem)
      return
    }
    const opened = await opening
    if (typeof opened === "string") {
      turnDown(file, opened)
      return
    }
    // One of the two libraries doesn't see a page, so a signature could end up on another.
    const differs = opened.pages !== check.pages
    if (differs) dispatch({ type: "refused", file, problem: "damaged" })
    if (differs || chosen.current !== file) {
      opened.close()
      return
    }
    const { warnings, covers } = check
    dispatch({ type: "opened", file, viewer: opened, warnings, covers })
  }

  const nameOfMark = (mark: Mark, among = marks) =>
    format(messages[mark.kind].name, { number: numberOf(among, mark) })

  const describe = (name: string, box: Box) => {
    if (sheet === undefined) return
    const line = lineNear(box, sheet.lines)
    const text = line && nameOf(line)
    const place = {
      name,
      left: Math.round((box.left / sheet.width) * 100),
      top: Math.round((box.top / sheet.height) * 100),
    }
    setSaid(
      text
        ? format(messages.mark.near, { ...place, line: text })
        : format(messages.mark.where, place),
    )
  }

  const place = (kind: Kind, art: Art, written?: DateFormat) => {
    if (paper === undefined || sheet === undefined || frame.current === null) return
    const [across, down] = middleOf(frame.current)
    const center: Point = [across * sheet.width, down * sheet.height]
    const taken = marks.filter((mark) => mark.page === page).map((mark) => mark.box)
    const box = clearOf(placeAt(center, sizeOf(art, kind, sheet), sheet), taken, sheet)
    count.current += 1
    const id = count.current
    fresh.current = id
    const covers = paper.covers
      .filter((cover) => cover.page === page)
      .map((cover) => onSheet(cover.box, sheet))
    const mark: Mark = { id, kind, page, art, box, covers, ...(written && { format: written }) }
    change({ type: "placed", mark })
    describe(nameOfMark(mark, [...marks, mark]), box)
  }

  const make = () => {
    dialog.current?.showModal()
    // Otherwise the name gets focus, and a phone's keyboard covers the place to draw.
    dialog.current?.focus()
  }

  const use = (art: Art) => {
    dispatch({ type: "made", signature: art })
    place("signature", art)
  }

  const date = async (written: DateFormat): Promise<Art | undefined> => {
    dateFormat.current = written
    setUnloaded(false)
    const writing = await handwrite(writeDate(new Date(), written, locale)).catch(() => undefined)
    if (writing !== undefined && "art" in writing) return writing.art
    setUnloaded(true)
    return undefined
  }

  const addDate = async () => {
    const written = dateFormat.current ?? formatOf(navigator.language)
    const art = await date(written)
    if (art) place("date", art, written)
  }

  const rewrite = async ({ id, box }: Mark, written: DateFormat) => {
    const art = await date(written)
    if (art === undefined || sheet === undefined) return
    const { width, height } = sizeOf(art, "date", sheet)
    // As tall as before, so that a date that was made bigger stays so.
    const scale = box.height / height
    const next = placeAt(
      [box.left + (width * scale) / 2, box.top + box.height / 2],
      { width: width * scale, height: box.height },
      sheet,
    )
    change({ type: "changed", id, change: { art, box: next, format: written } })
  }

  const remove = (mark: Mark) => {
    change({ type: "removed", id: mark.id })
    setSaid(format(messages.mark.removed, { name: nameOfMark(mark) }))
    adder.current?.focus()
  }

  const turn = (next: number) => {
    if (viewer === undefined) return
    dispatch({ type: "turned", page: next })
    setSaid(format(messages.page.name, { page: next + 1, count: viewer.pages }))
  }

  const sign = async () => {
    if (paper === undefined || viewer === undefined || outcome.step === "signing") return
    dispatch({ type: "started" })
    const run = async (): Promise<Outcome> => {
      const drawings = marks.map(({ page: on, art, box }): Drawing => {
        const known = viewer.known(on)
        // Nobody can put a mark on a page before its size is known.
        if (known === undefined) throw new Error(`Page ${on} was never shown.`)
        return { page: on, art, matrix: matrixOf(art, box, known) }
      })
      const blob = await work().run("sign", { file: paper.file, drawings })
      return { step: "done", url: URL.createObjectURL(blob) }
    }
    const result = await run().catch((error: unknown): Outcome => ({
      step: "failed",
      unloaded: error instanceof Unloaded,
    }))
    dispatch({ type: "went", outcome: result })
  }

  const news = () => {
    if (stalled) return messages.stalled
    if (paper && !viewer) return messages.opening
    if (unloaded) return messages.unloaded
    if (viewer && marks.length === 0) return messages.empty
    if (outcome.step === "done") return messages.done
    if (outcome.step === "failed") return outcome.unloaded ? messages.stalled : messages.failed
    return ""
  }

  const hidden = hiddenAmong(marks).map((mark) => nameOfMark(mark))
  const active = marks.find(({ id }) => id === selected)
  const done = outcome.step === "done"

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={paper !== undefined}>
        <FileUpload
          accept={{ "application/pdf": [".pdf"] }}
          maxFiles={1}
          acceptedFiles={paper ? [paper.file] : []}
          onFileAccept={({ files: [file] }) => choose(file)}
          messages={{
            ...messages.file,
            reasons: {
              FILE_INVALID_TYPE: messages.problems.format,
              TOO_MANY_FILES: messages.file.many,
            },
          }}
          problems={
            refusal ? [format(messages.problems[refusal.problem], { file: refusal.file })] : []
          }
        />
        <Notices messages={paper?.warnings.map((warning) => messages.warnings[warning]) ?? []} />
        {viewer && (
          <>
            <div className="flex flex-col gap-3">
              {viewer.pages > 1 && (
                <PageNav page={page} pages={viewer.pages} messages={messages.page} onTurn={turn} />
              )}
              <PageView
                key={page}
                ref={frame}
                viewer={viewer}
                page={page}
                sheet={sheet}
                isWaiting={waiting === paper?.file}
                name={format(messages.page.name, { page: page + 1, count: viewer.pages })}
                messages={messages.page}
                onLeave={() => dispatch({ type: "selected", id: undefined })}
              >
                {sheet &&
                  marks
                    .filter((mark) => mark.page === page)
                    .map((mark) => (
                      <MarkView
                        key={mark.id}
                        mark={mark}
                        sheet={sheet}
                        name={nameOfMark(mark)}
                        removeLabel={format(messages.mark.remove, { name: nameOfMark(mark) })}
                        hint={hint}
                        selected={mark.id === selected}
                        scale={() => sheet.width / (frame.current?.clientWidth || sheet.width)}
                        onMount={(button) => {
                          if (fresh.current !== mark.id) return
                          fresh.current = null
                          button.focus()
                        }}
                        onSelect={() => {
                          if (mark.id !== selected) dispatch({ type: "selected", id: mark.id })
                        }}
                        onChange={(box) =>
                          change({ type: "changed", id: mark.id, change: { box } })
                        }
                        onSettle={(box) => describe(nameOfMark(mark), box)}
                        onRemove={() => remove(mark)}
                      />
                    ))}
              </PageView>
              <LoadAgain messages={messages.page} />
              <p id={hint} hidden>
                {messages.mark.hint}
              </p>
              {active && sheet && (
                <MarkControls
                  mark={active}
                  sheet={sheet}
                  name={nameOfMark(active)}
                  locale={locale}
                  messages={messages}
                  onChange={(box) => {
                    change({ type: "changed", id: active.id, change: { box } })
                    describe(nameOfMark(active), box)
                  }}
                  onFormat={(written) => rewrite(active, written)}
                />
              )}
              {/* Within reach however tall the page is, as it is often signed at its end. */}
              <div className="sticky bottom-0 z-10 bg-canvas/95 py-3">
                <Actions>
                  <Button variant={marks.length > 0 ? "outline" : "solid"} asChild>
                    <button
                      ref={adder}
                      type="button"
                      disabled={sheet === undefined}
                      onClick={() => (signature ? place("signature", signature) : make())}
                    >
                      {messages.signature.add}
                    </button>
                  </Button>
                  {signature && (
                    <Button variant="outline" disabled={sheet === undefined} onClick={() => make()}>
                      {messages.signature.renew}
                    </Button>
                  )}
                  <Button variant="outline" disabled={sheet === undefined} onClick={addDate}>
                    {messages.date.add}
                  </Button>
                </Actions>
              </div>
              <output className="sr-only">{said}</output>
            </div>
            {/* By the button that makes the file, as the preview can't show it. */}
            <Notices
              messages={
                hidden.length > 0
                  ? [
                      format(messages.covered, {
                        names: new Intl.ListFormat(locale).format(hidden),
                      }),
                    ]
                  : []
              }
            />
            {marks.length > 0 && (
              <Actions>
                <Button
                  variant={done ? "outline" : "solid"}
                  onClick={sign}
                  disabled={outcome.step === "signing"}
                  aria-describedby={status}
                >
                  {messages.sign}
                </Button>
                {done && (
                  <Button asChild>
                    <a href={outcome.url} download={nameOfResult(paper.file.name)}>
                      {messages.download}
                    </a>
                  </Button>
                )}
              </Actions>
            )}
          </>
        )}
        {stalled && (
          <Actions>
            <Button onClick={() => choose(paper?.file)}>{messages.retry}</Button>
          </Actions>
        )}
        <Status id={status}>{news()}</Status>
        {outcome.step === "signing" && <Progress label={messages.signing} value={null} />}
        {viewer && viewer.pages > 1 && marks.length > 0 && (
          <p className="text-center text-sm text-muted">
            {format(messages.placed, {
              pages: new Intl.ListFormat(locale).format(
                pagesWith(marks).map((index) => String(index + 1)),
              ),
            })}
          </p>
        )}
        <p className="text-center text-sm text-muted">{messages.nature}</p>
        <SignatureDialog ref={dialog} locale={locale} messages={messages} onUse={use} />
      </Workspace>
    </LocaleProvider>
  )
}
