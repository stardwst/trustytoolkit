import { Button } from "@trustytoolkit/design-system/button"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { Actions, Status } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { useId, type ReactNode } from "react"

import { LoadAgain } from "./LoadAgain.tsx"
import type { PageMessages } from "./messages.ts"
import { PageGrid, type Arrange, type Tone } from "./PageGrid.tsx"
import { everyPage } from "./ranges.ts"
import type { Pictures } from "./usePreviews.ts"
import type { Ranges } from "./useRanges.ts"

type Props = {
  pictures: Pictures
  ranges: Ranges
  messages: PageMessages["pages"]
  /** Says more about a page than its number, to screen readers. */
  labelOf?: (page: number) => string
  angles?: ReadonlyMap<number, number>
  tone?: Tone
  arrange?: Arrange
  /** What can be done with the chosen pages. */
  children?: ReactNode
}

/** Lets people choose pages by typing their numbers or by looking at them. */
export const PagePicker = ({ pictures, ranges, messages, children, ...grid }: Props) => {
  const keys = useId()
  const { count, pages, problem } = ranges
  const { previews, problem: failure, onUnloaded, retry } = pictures

  return (
    <div className="flex flex-col gap-3">
      <Field
        label={messages.field}
        hint={messages.hint}
        invalid={problem !== undefined}
        error={problem && format(messages[problem], { count })}
      >
        <Input
          value={ranges.text}
          onChange={({ target }) => ranges.type(target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button variant="outline" onClick={() => ranges.set(everyPage(count))}>
          {messages.all}
        </Button>
        <Button
          variant="outline"
          onClick={() => ranges.set([])}
          disabled={pages.size === 0 && ranges.text === ""}
        >
          {messages.none}
        </Button>
        <output className="text-muted tabular-nums">
          {format(messages.chosen, { chosen: pages.size, count })}
        </output>
      </div>
      {children}
      <Status>{failure ? messages[failure] : ""}</Status>
      {failure === "unloaded" && (
        <Actions>
          <Button variant="outline" onClick={retry}>
            {messages.retry}
          </Button>
        </Actions>
      )}
      <LoadAgain messages={messages} />
      {previews && (
        <PageGrid
          previews={previews}
          onUnloaded={onUnloaded}
          count={count}
          chosen={pages}
          onChoose={ranges.choose}
          labelOf={(page) => format(messages.page, { page })}
          label={messages.group}
          describedBy={keys}
          {...grid}
        />
      )}
      <p id={keys} className="text-sm text-muted pointer-coarse:sr-only">
        {messages.keys}
      </p>
    </div>
  )
}
