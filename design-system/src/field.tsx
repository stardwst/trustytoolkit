import { Field as Ark } from "@ark-ui/react/field"
import { cn } from "@trustytoolkit/utils/cn"
import type { ReactNode, RefAttributes } from "react"

export type FieldProps = Ark.RootProps & {
  label: ReactNode
  hint?: ReactNode
  /** Shown while the field is `invalid`. */
  error?: ReactNode
}

/** A label, a control such as `Input`, and the control's hint and error, tied together. */
export const Field = ({ label, hint, error, className, children, ...props }: FieldProps) => (
  <Ark.Root className={cn("flex flex-col gap-1", className)} {...props}>
    <Ark.Label className="font-medium">{label}</Ark.Label>
    {children}
    {hint && <Ark.HelperText className="text-sm text-muted">{hint}</Ark.HelperText>}
    {error && <Ark.ErrorText className="text-sm font-medium text-danger">{error}</Ark.ErrorText>}
  </Ark.Root>
)

const control =
  "w-full border bg-surface px-3 placeholder:text-muted disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted aria-invalid:border-danger"

/**
 * For text that nobody else should get: browsers can keep it for the next visit, or send it away to
 * check its spelling, to suggest how it goes on or to translate it.
 */
export const confidential = {
  autoComplete: "off",
  spellCheck: false,
  translate: "no",
  writingsuggestions: "false",
} as const

/** For text that has to stay as it is typed, such as a link or code. */
export const literal = { autoCapitalize: "none", autoCorrect: "off" } as const

type InputProps = Ark.InputProps & RefAttributes<HTMLInputElement>

export const Input = ({ className, ...props }: InputProps) => (
  <Ark.Input className={cn(control, "min-h-11", className)} {...props} />
)

type TextareaProps = Ark.TextareaProps & RefAttributes<HTMLTextAreaElement>

export const Textarea = ({ className, ...props }: TextareaProps) => (
  <Ark.Textarea className={cn(control, "min-h-32 py-2", className)} {...props} />
)
