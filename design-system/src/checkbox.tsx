import { Checkbox as Ark } from "@ark-ui/react/checkbox"
import { cn } from "@trustytoolkit/utils/cn"

/** A checkbox whose children are its label. */
export const Checkbox = ({ className, children, ...props }: Ark.RootProps) => (
  <Ark.Root
    className={cn(
      "inline-flex min-h-11 cursor-pointer items-center gap-2 align-middle data-disabled:cursor-not-allowed data-disabled:text-muted",
      className,
    )}
    {...props}
  >
    <Ark.Control className="flex size-5 shrink-0 items-center justify-center border bg-surface data-disabled:border-dashed data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-ink">
      <Ark.Indicator className="size-3 bg-accent" />
      <Ark.Indicator indeterminate className="h-0.5 w-3 bg-accent" />
    </Ark.Control>
    <Ark.Label>{children}</Ark.Label>
    <Ark.HiddenInput />
  </Ark.Root>
)
