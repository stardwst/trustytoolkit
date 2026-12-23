import { Select as Ark, createListCollection } from "@ark-ui/react/select"
import { cn } from "@trustytoolkit/utils/cn"
import { useMemo, useRef, type ReactNode } from "react"

export type SelectItem = { label: string; value: string; disabled?: boolean }

export type SelectProps = Omit<Ark.RootProps<SelectItem>, "collection" | "children"> & {
  label: ReactNode
  items: readonly SelectItem[]
  placeholder?: string
}

/**
 * Gives the button focus as its list closes, unless the person has already gone somewhere else.
 *
 * Ark does that itself, but a frame later and wherever the person is by then. On a slow device that
 * is late enough to take the keyboard from the next field, where a letter would pick another item.
 */
const takeFocus = (button: HTMLButtonElement, list: HTMLElement | null) => {
  const { activeElement, body } = document
  if (activeElement === body || list?.contains(activeElement)) button.focus({ preventScroll: true })
  // Ark's own call comes in the first of these frames.
  button.focus = () => {}
  requestAnimationFrame(() => requestAnimationFrame(() => Reflect.deleteProperty(button, "focus")))
}

/** A list to pick from, with its label. */
export const Select = ({
  label,
  items,
  placeholder,
  className,
  onOpenChange,
  ...props
}: SelectProps) => {
  const collection = useMemo(() => createListCollection({ items }), [items])
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const change = (details: Ark.OpenChangeDetails) => {
    if (!details.open && button.current) takeFocus(button.current, list.current)
    onOpenChange?.(details)
  }

  return (
    <Ark.Root
      collection={collection}
      className={cn("flex flex-col gap-1", className)}
      {...props}
      onOpenChange={change}
    >
      <Ark.Label className="font-medium">{label}</Ark.Label>
      <Ark.Control>
        <Ark.Trigger
          ref={button}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border bg-surface px-3 text-left data-disabled:cursor-not-allowed data-disabled:border-dashed data-disabled:text-muted"
        >
          <Ark.ValueText placeholder={placeholder} />
          <Ark.Indicator aria-hidden>▾</Ark.Indicator>
        </Ark.Trigger>
      </Ark.Control>
      <Ark.Positioner>
        <Ark.Content
          ref={list}
          // Ark leaves a closed list in place for another frame, where the Tab key would find it.
          className="z-20 max-h-64 w-(--reference-width) overflow-y-auto border bg-surface data-[state=closed]:hidden"
        >
          {items.map((item) => (
            <Ark.Item
              key={item.value}
              item={item}
              className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 data-disabled:cursor-not-allowed data-disabled:text-muted data-highlighted:bg-ink data-highlighted:text-surface"
            >
              <Ark.ItemText>{item.label}</Ark.ItemText>
              <Ark.ItemIndicator aria-hidden>✓</Ark.ItemIndicator>
            </Ark.Item>
          ))}
        </Ark.Content>
      </Ark.Positioner>
      <Ark.HiddenSelect />
    </Ark.Root>
  )
}
