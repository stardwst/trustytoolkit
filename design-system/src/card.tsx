import { ark, type HTMLArkProps } from "@ark-ui/react/factory"
import { cn } from "@trustytoolkit/utils/cn"

export type CardProps = HTMLArkProps<"div"> & {
  /** For a card that is a link as a whole. */
  interactive?: boolean
}

/** A surface that holds what belongs together. With `asChild` it is the element inside it. */
export const Card = ({ interactive = false, className, ...props }: CardProps) => (
  <ark.div
    className={cn(
      "rounded-lg border bg-surface p-5 shadow-raised sm:p-6",
      interactive &&
        "relative transition-[border-color,box-shadow] duration-150 hover:border-brand hover:shadow-overlay",
      className,
    )}
    {...props}
  />
)
