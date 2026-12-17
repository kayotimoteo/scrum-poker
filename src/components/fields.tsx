import * as m from "../paraglide/messages.js"
import { useTranslate } from "../i18n/messages"
import { Button } from "@base-ui/react/button"
import { Input } from "@base-ui/react/input"
import type { ComponentProps, ReactNode } from "react"
import { useEffect, useId, useState } from "react"
import { normalizeRoomCode } from "../domain/deck-code"
import { cn } from "../lib/utils"
import { focusVisible } from "./actions"
import { Icon } from "./icon"

/** Show confirmation for two seconds when `onCopy` reports success. */
export function RoomCodeField({ code, onCopy }: { code: string; onCopy: (code: string) => Promise<boolean> }) {
  const t = useTranslate()
  const normalized = normalizeRoomCode(code)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <div className="inline-flex h-9 items-center rounded-md border border-input bg-card font-mono">
      <span className="ps-3 pe-2.5 text-[11px] tracking-[0.1em] text-muted-foreground uppercase">{t(m.room)}</span>
      <span className="pe-3 text-[13px] font-medium tracking-[0.04em]">{normalized ?? "—"}</span>
      <Button disabled={!normalized} onClick={() => {
        if (normalized) void onCopy(normalized).then((ok) => { if (ok) setCopied(true) })
      }} className={cn(
        "inline-flex h-full cursor-pointer items-center gap-1.5 rounded-e-[7px] border-s border-input bg-secondary px-3 font-sans text-[13px] font-medium enabled:hover:bg-accent disabled:cursor-default disabled:opacity-35",
        focusVisible,
      )}>
        {copied
          ? <span key="ok" className="inline-flex animate-[fade-in_160ms_ease] items-center gap-1.5 text-success"><Icon name="check" />{t(m.copied)}</span>
          : <span key="copy" className="inline-flex items-center gap-1.5"><Icon name="copy" />{t(m.copy_link)}</span>}
      </Button>
    </div>
  )
}

type FieldInputProps = Omit<ComponentProps<typeof Input>, "className">

export function InputField({ id, label, hint, error, className, "aria-describedby": describedBy, ...props }: FieldInputProps & {
  label: string
  hint?: string
  /** The validation message replaces the hint while present. */
  error?: string
  className?: string
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const description = [describedBy, error ? `${inputId}-error` : hint && `${inputId}-hint`].filter(Boolean).join(" ")
  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      <label htmlFor={inputId} className="text-[13px] leading-5 font-medium">{label}</label>
      <Input {...props} id={inputId} aria-invalid={error ? true : undefined} aria-describedby={description || undefined} className={cn(
        "h-11 w-full rounded-md border border-input bg-background px-3.5 text-[15px] caret-primary outline-none motion-reduce:[caret-animation:manual] transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-primary focus:ring-3 focus:ring-accent disabled:opacity-35",
        error && "border-destructive/70 focus:border-destructive focus:ring-destructive/15",
      )} />
      {error
        ? <FieldError id={`${inputId}-error`}>{error}</FieldError>
        : hint && <span id={`${inputId}-hint`} className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  )
}

/** Field or form error with an icon, warning color, and a short entrance animation. */
export function FieldError({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <p id={id} role="alert" className={cn("flex motion-safe:animate-field-errorr items-start gap-1.5 text-[13px] leading-[18px] text-destructive", className)}>
      <Icon name="warning" weight="fill" className="mt-px size-[15px] shrink-0" />
      <span>{children}</span>
    </p>
  )
}

type TopicFieldProps = {
  label?: string
  value: string
  meta?: string
} & (
  | { mode: "read"; href?: string; actions?: ReactNode }
  | ({ mode: "edit" } & Pick<FieldInputProps, "onValueChange" | "onBlur" | "onKeyDown" | "placeholder" | "disabled" | "ref">)
)

export function TopicField({ label, value, meta, ...props }: TopicFieldProps) {
  const t = useTranslate()
  label ??= t(m.topic)
  const id = useId()
  const valueStyle = "block w-full truncate text-[17px] leading-[22px] font-medium tracking-[-0.01em]"
  const { mode } = props
  return (
    <div className={cn(
      "flex min-h-[62px] w-full items-center gap-3.5 rounded-xl border border-input bg-card py-2.5 ps-3 pe-4",
      mode === "edit" && "border-primary ring-3 ring-accent",
    )}>
      <span className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-md bg-accent text-lg text-primary",
        mode === "read" && props.actions && "max-[400px]:hidden",
      )}><Icon name="link" /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {mode === "edit" ? (
          <>
            <label htmlFor={id} className="text-xs text-muted-foreground">{label}</label>
            <Input id={id} value={value} ref={props.ref} onValueChange={props.onValueChange} onBlur={props.onBlur} onKeyDown={props.onKeyDown} placeholder={props.placeholder} disabled={props.disabled}
              className={cn(valueStyle, "caret-primary outline-none motion-reduce:[caret-animation:manual] placeholder:text-muted-foreground disabled:opacity-35")} />
          </>
        ) : (
          <>
            <span className="text-xs text-muted-foreground">{label}</span>
            {props.href && /^https?:\/\//i.test(props.href)
              ? <a className={cn(valueStyle, "underline decoration-input underline-offset-4", focusVisible)} href={props.href}>{value}</a>
              : <span className={valueStyle}>{value}</span>}
          </>
        )}
      </div>
      {meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
      {mode === "read" && props.actions}
    </div>
  )
}
