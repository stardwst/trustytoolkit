import { Field as Ark } from "@ark-ui/react/field"
import { cn } from "@trustytoolkit/utils/cn"
import { OctagonAlert } from "lucide-react"
import type { ReactNode } from "react"

export type FieldProps = Ark.RootProps & {
  label: ReactNode
  hint?: ReactNode
  /** Shown while the field is `invalid`. */
  error?: ReactNode
}

/** A label, a control such as `Input`, and the control's hint and error, tied together. */
export const Field = ({ label, hint, error, className, children, ...props }: FieldProps) => (
  <Ark.Root className={cn("flex flex-col gap-1.5", className)} {...props}>
    <Ark.Label className="font-semibold">{label}</Ark.Label>
    {children}
    {hint && <Ark.HelperText className="text-sm text-muted">{hint}</Ark.HelperText>}
    {error && (
      <Ark.ErrorText className="flex items-start gap-1.5 text-sm font-medium text-danger">
        <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>{error}</span>
      </Ark.ErrorText>
    )}
  </Ark.Root>
)

const control =
  "w-full rounded-md border border-edge bg-surface px-3.5 transition-colors duration-150 placeholder:text-muted hover:border-brand focus-gap disabled:cursor-not-allowed disabled:border-line disabled:bg-sunken disabled:text-muted aria-invalid:border-danger aria-invalid:bg-danger-soft"

export const Input = ({ className, ...props }: Ark.InputProps) => (
  <Ark.Input className={cn(control, "min-h-control", className)} {...props} />
)

export const Textarea = ({ className, ...props }: Ark.TextareaProps) => (
  <Ark.Textarea className={cn(control, "min-h-32 py-2.5", className)} {...props} />
)
