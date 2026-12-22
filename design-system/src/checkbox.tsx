import { Checkbox as Ark } from "@ark-ui/react/checkbox"
import { cn } from "@trustytoolkit/utils/cn"
import { Check, Minus } from "lucide-react"

/** A checkbox whose children are its label. */
export const Checkbox = ({ className, children, ...props }: Ark.RootProps) => (
  <Ark.Root
    className={cn(
      "inline-flex min-h-control cursor-pointer items-center gap-2.5 align-middle data-disabled:cursor-not-allowed data-disabled:text-muted",
      className,
    )}
    {...props}
  >
    <Ark.Control
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-sm border-2 border-edge bg-surface text-on-brand transition-colors duration-150",
        "data-hover:border-brand data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand",
        "data-focus-visible:shadow-[0_0_0_2px_var(--color-signal)] data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-ink",
        "data-disabled:border-line data-disabled:bg-sunken data-disabled:text-muted",
      )}
    >
      <Ark.Indicator>
        <Check aria-hidden="true" strokeWidth={3} className="size-4" />
      </Ark.Indicator>
      <Ark.Indicator indeterminate>
        <Minus aria-hidden="true" strokeWidth={3} className="size-4" />
      </Ark.Indicator>
    </Ark.Control>
    <Ark.Label>{children}</Ark.Label>
    <Ark.HiddenInput />
  </Ark.Root>
)
