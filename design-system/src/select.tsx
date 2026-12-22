import { Select as Ark, createListCollection } from "@ark-ui/react/select"
import { cn } from "@trustytoolkit/utils/cn"
import { Check, ChevronDown } from "lucide-react"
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
    <Ark.Root collection={collection} className={cn("flex flex-col gap-1.5", className)} {...props}>
      <Ark.Label className="font-semibold">{label}</Ark.Label>
      <Ark.Control>
        <Ark.Trigger className="flex min-h-control w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-edge bg-surface px-3.5 text-left focus-gap transition-colors duration-150 hover:border-brand data-disabled:cursor-not-allowed data-disabled:border-line data-disabled:bg-sunken data-disabled:text-muted data-placeholder-shown:text-muted">
          <Ark.ValueText placeholder={placeholder} />
          <Ark.Indicator className="transition-transform duration-150 data-[state=open]:rotate-180">
            <ChevronDown aria-hidden="true" className="size-5" />
          </Ark.Indicator>
        </Ark.Trigger>
      </Ark.Control>
      <Ark.Positioner>
        <Ark.Content className="z-10 max-h-64 w-(--reference-width) overflow-y-auto rounded-md border border-edge bg-surface p-1 shadow-overlay">
          {items.map((item) => (
            <Ark.Item
              key={item.value}
              item={item}
              className="flex min-h-control cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 data-disabled:cursor-not-allowed data-disabled:text-muted data-highlighted:bg-brand-soft data-[state=checked]:font-semibold forced-colors:data-highlighted:outline-2"
            >
              <Ark.ItemText>{item.label}</Ark.ItemText>
              <Ark.ItemIndicator>
                <Check aria-hidden="true" className="size-5 text-brand" />
              </Ark.ItemIndicator>
            </Ark.Item>
          ))}
        </Ark.Content>
      </Ark.Positioner>
      <Ark.HiddenSelect />
    </Ark.Root>
  )
}
