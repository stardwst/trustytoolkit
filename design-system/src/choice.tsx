import { RadioGroup as Ark } from "@ark-ui/react/radio-group"
import { cn } from "@trustytoolkit/utils/cn"
import { useId, type ReactNode } from "react"

export type ChoiceItem = {
  value: string
  label: string
  /** A line that says what choosing it means. */
  hint?: string
  disabled?: boolean
}

export type ChoiceProps = Omit<Ark.RootProps, "children"> & {
  label: ReactNode
  items: readonly ChoiceItem[]
}

/** One option out of a few, all of them in view. For a longer list there is `Select`. */
export const Choice = ({ label, items, className, ...props }: ChoiceProps) => {
  const id = useId()
  const explained = items.some(({ hint }) => hint)

  return (
    <Ark.Root className={cn("flex flex-col gap-2", className)} {...props}>
      <Ark.Label className="font-medium">{label}</Ark.Label>
      <div
        className={cn(
          "grid gap-2",
          // Explanations need the width of a phone. Short labels fit next to each other.
          explained ? "sm:auto-cols-fr sm:grid-flow-col" : "auto-cols-fr grid-flow-col",
        )}
      >
        {items.map(({ value, label: name, hint, disabled }) => (
          <Ark.Item
            key={value}
            value={value}
            disabled={disabled}
            className="flex min-h-11 cursor-pointer items-start gap-2 border border-line bg-surface px-3 py-2.5 hover:border-accent data-disabled:cursor-not-allowed data-disabled:border-dashed data-disabled:text-muted data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-accent data-[state=checked]:border-accent data-[state=checked]:ring-1 data-[state=checked]:ring-accent"
          >
            <Ark.ItemControl className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-surface before:size-2.5 before:rounded-full data-disabled:border-dashed data-[state=checked]:before:bg-accent forced-colors:data-[state=checked]:before:bg-[Highlight]" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <Ark.ItemText className="font-medium">{name}</Ark.ItemText>
              {hint && (
                <span id={`${id}-${value}`} className="text-sm text-muted">
                  {hint}
                </span>
              )}
            </span>
            <Ark.ItemHiddenInput aria-describedby={hint && `${id}-${value}`} />
          </Ark.Item>
        ))}
      </div>
    </Ark.Root>
  )
}
