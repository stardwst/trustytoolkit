import { Select as Ark, createListCollection } from "@ark-ui/react/select"
import { cn } from "@trustytoolkit/utils/cn"
import { useMemo, type ReactNode } from "react"

export type SelectItem = { label: string; value: string; disabled?: boolean }

export type SelectProps = Omit<Ark.RootProps<SelectItem>, "collection" | "children"> & {
  label: ReactNode
  items: readonly SelectItem[]
  placeholder?: string
}

/** A list to pick from, with its label. */
export const Select = ({ label, items, placeholder, className, ...props }: SelectProps) => {
  const collection = useMemo(() => createListCollection({ items }), [items])

  return (
    <Ark.Root collection={collection} className={cn("flex flex-col gap-1", className)} {...props}>
      <Ark.Label className="font-medium">{label}</Ark.Label>
      <Ark.Control>
        <Ark.Trigger className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border bg-surface px-3 text-left data-disabled:cursor-not-allowed data-disabled:border-dashed data-disabled:text-muted">
          <Ark.ValueText placeholder={placeholder} />
          <Ark.Indicator aria-hidden>▾</Ark.Indicator>
        </Ark.Trigger>
      </Ark.Control>
      <Ark.Positioner>
        <Ark.Content className="z-20 max-h-64 w-(--reference-width) overflow-y-auto border bg-surface">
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
