import { Button } from "@trustytoolkit/design-system/button"
import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { Choice } from "@trustytoolkit/design-system/choice"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Select } from "@trustytoolkit/design-system/select"
import { useLasting } from "@trustytoolkit/design-system/timing"
import { Actions, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { separators, type Separator } from "./passphrase.ts"
import { kinds, type Kind } from "./password.ts"
import { pick } from "./random.ts"
import {
  limits,
  bitsOf,
  make,
  modes,
  numberIn,
  usual,
  type Secret,
  type Settings,
} from "./settings.ts"
import { strengthOf } from "./strength.ts"
import type { Messages } from "./tool.ts"
import { loadWords } from "./words.ts"

type Props = { locale: string; messages: Messages }

const isSeparator = (value: string | undefined): value is Separator =>
  value !== undefined && value in separators

/** Marks a text on the page, so that a person can copy it by hand. */
const select = (element: HTMLElement | null) => {
  if (element !== null) getSelection()?.selectAllChildren(element)
}

export const PasswordGenerator = ({ locale, messages }: Props) => {
  const shown = useRef<HTMLParagraphElement>(null)
  const [settings, setSettings] = useState(usual)
  const [words, setWords] = useState<string[]>()
  const [missing, setMissing] = useState(false)
  const [secret, setSecret] = useState<Secret>()
  const [copy, setCopy] = useState<{ of: Secret; how: "copied" | "blocked" }>()

  // For everyone, and as the page opens. Later, the request would tell who wants a passphrase.
  useEffect(() => {
    loadWords().then(setWords, () => setMissing(true))
  }, [])

  // Only in the browser, as a password in the built page would be the same for everyone.
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- Chance can't be worked out while rendering.
    if (secret === undefined) setSecret(make(settings, words, pick))
  }, [secret, settings, words])

  // A copy can take a moment, and only counts for the password that is still on the page.
  const copied = copy !== undefined && copy.of === secret ? copy.how : undefined

  useEffect(() => {
    if (copied === "blocked") select(shown.current)
  }, [copied])

  /** How often a person has asked for another one. The text for screen readers is new each time. */
  const [asked, setAsked] = useState(0)

  const renew = () => {
    setSecret(undefined)
    setAsked(0)
  }

  const renewAgain = () => {
    setSecret(undefined)
    setAsked(asked + 1)
  }

  // A browser can keep the whole page for when somebody comes back to it, who may be another person.
  // So the password goes as the page is left, and the new one is one that nobody has seen.
  useEffect(() => {
    const forget = () =>
      flushSync(() => {
        setSettings(usual)
        setSecret(undefined)
        setCopy(undefined)
        setAsked(0)
      })
    addEventListener("pagehide", forget)
    return () => removeEventListener("pagehide", forget)
  }, [])

  const set = (change: Partial<Settings>) => {
    setSettings({ ...settings, ...change })
    renew()
  }

  const toggle = (kind: Kind, on: boolean) =>
    set({ kinds: kinds.filter((known) => (known === kind ? on : settings.kinds.includes(known))) })

  const copySecret = async () => {
    if (secret === undefined) return
    try {
      await navigator.clipboard.writeText(secret.text)
      setCopy({ of: secret, how: "copied" })
    } catch {
      setCopy({ of: secret, how: "blocked" })
    }
  }

  const number = (value: number) => new Intl.NumberFormat(locale).format(value)

  const amount = (name: keyof typeof limits) => {
    const { min, max } = limits[name]
    const range = { min: number(min), max: number(max) }
    return (
      <Field
        label={messages[name].label}
        hint={format(messages[name].hint, range)}
        error={format(messages[name].error, range)}
        invalid={numberIn(settings, name) === undefined}
      >
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={settings[name]}
          onChange={({ target }) => set({ [name]: target.value })}
        />
      </Field>
    )
  }

  const passphrase = settings.mode === "passphrase"
  const bits = bitsOf(settings, words)
  const loading = useLasting(passphrase && words === undefined && !missing)

  return (
    <LocaleProvider locale={locale}>
      <Workspace active>
        <Choice
          label={messages.mode.label}
          items={modes.map((value) => ({ value, ...messages.mode[value] }))}
          value={settings.mode}
          onValueChange={({ value }) =>
            set({ mode: modes.find((known) => known === value) ?? settings.mode })
          }
        />
        <fieldset>
          <legend className="mb-1 font-medium">{messages.result[settings.mode]}</legend>
          {/* Not a text field, as browsers save those. And a translator would send it away. */}
          <p
            ref={shown}
            translate="no"
            dir="ltr"
            className="min-h-20 border bg-surface px-3 py-2 font-mono text-lg wrap-anywhere whitespace-pre-wrap select-all"
          >
            {secret?.text}
          </p>
        </fieldset>
        <Status>
          {/* The page is sent with it. If it came with the password, it would move the buttons. */}
          {bits !== undefined &&
            format(messages.strength[strengthOf(bits)], { bits: number(Math.floor(bits)) })}
        </Status>
        <Status>{passphrase && missing ? messages.missing : loading && messages.loading}</Status>
        <Actions>
          <Button disabled={secret === undefined} onClick={copySecret}>
            {messages.copy}
          </Button>
          <Button variant="outline" disabled={secret === undefined} onClick={renewAgain}>
            {messages.renew[settings.mode]}
          </Button>
        </Actions>
        {/* The password itself isn't read out, as others may hear it. */}
        <output className="sr-only">
          {asked > 0 && <span key={asked}>{messages.made[settings.mode]}</span>}
        </output>
        <Status>{copied && messages[copied]}</Status>
        {passphrase ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {amount("count")}
              <Select
                label={messages.separator.label}
                items={Object.keys(separators)
                  .filter(isSeparator)
                  .map((value) => ({ value, label: messages.separator[value] }))}
                value={[settings.separator]}
                onValueChange={({ value: [next] }) => isSeparator(next) && set({ separator: next })}
              />
            </div>
            <div className="flex flex-col items-start">
              <Checkbox
                checked={settings.capitals}
                onCheckedChange={({ checked }) => set({ capitals: checked === true })}
              >
                {messages.capitals}
              </Checkbox>
              <Checkbox
                checked={settings.digit}
                onCheckedChange={({ checked }) => set({ digit: checked === true })}
              >
                {messages.digit}
              </Checkbox>
            </div>
          </>
        ) : (
          <>
            {amount("length")}
            <fieldset className="flex flex-col">
              <legend className="font-medium">{messages.kinds.label}</legend>
              <div className="grid justify-items-start gap-x-4 sm:grid-cols-2">
                {kinds.map((kind) => (
                  <Checkbox
                    key={kind}
                    checked={settings.kinds.includes(kind)}
                    onCheckedChange={({ checked }) => toggle(kind, checked === true)}
                  >
                    {messages.kinds[kind]}
                  </Checkbox>
                ))}
              </div>
              <output className="text-sm font-medium text-danger">
                {settings.kinds.length === 0 && messages.kinds.none}
              </output>
            </fieldset>
            <Checkbox
              className="self-start"
              checked={settings.distinct}
              onCheckedChange={({ checked }) => set({ distinct: checked === true })}
            >
              {messages.distinct}
            </Checkbox>
          </>
        )}
      </Workspace>
    </LocaleProvider>
  )
}
