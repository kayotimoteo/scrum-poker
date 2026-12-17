import { Button } from "@base-ui/react/button"
import { Input } from "@base-ui/react/input"
import type { ComponentProps } from "react"
import { useId } from "react"
import { normalizarCodigoSala } from "../domain/codigo-baralho"
import { cn } from "../lib/utils"
import { focusVisible } from "./actions"
import { Icon } from "./icon"

export function RoomCodeField({ code, onCopy }: { code: string; onCopy: (code: string) => void }) {
  const normalized = normalizarCodigoSala(code)
  return (
    <div className="inline-flex h-9 items-center rounded-md border border-input bg-card font-mono">
      <span className="ps-3 pe-2.5 text-[11px] tracking-[0.1em] text-muted-foreground uppercase">Sala</span>
      <span className="pe-3 text-[13px] font-medium tracking-[0.04em]">{normalized ?? "—"}</span>
      <Button disabled={!normalized} onClick={() => normalized && onCopy(normalized)} className={cn(
        "inline-flex h-full cursor-pointer items-center gap-1.5 rounded-e-[7px] border-s border-input bg-secondary px-3 font-sans text-[13px] font-medium enabled:hover:bg-accent disabled:cursor-default disabled:opacity-35",
        focusVisible,
      )}>
        <Icon name="copy" />
        Copiar link
      </Button>
    </div>
  )
}

type FieldInputProps = Omit<ComponentProps<typeof Input>, "className">

export function InputField({ id, label, hint, className, "aria-describedby": describedBy, ...props }: FieldInputProps & {
  label: string
  hint?: string
  className?: string
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const description = [describedBy, hint && `${inputId}-hint`].filter(Boolean).join(" ")
  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      <label htmlFor={inputId} className="text-[13px] font-medium">{label}</label>
      <Input {...props} id={inputId} aria-describedby={description || undefined} className="h-11 w-full rounded-md border border-input bg-background px-3.5 text-[15px] caret-primary outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-3 focus:ring-accent disabled:opacity-35" />
      {hint && <span id={`${inputId}-hint`} className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  )
}

type TopicFieldProps = {
  label?: string
  value: string
  meta?: string
} & (
  | { mode: "read"; href?: string }
  | ({ mode: "edit" } & Pick<FieldInputProps, "onValueChange" | "onBlur" | "onKeyDown" | "placeholder" | "disabled" | "ref">)
)

export function TopicField({ label = "Item em discussão", value, meta, ...props }: TopicFieldProps) {
  const id = useId()
  const valueStyle = "block w-full truncate text-[17px] leading-[22px] font-medium tracking-[-0.01em]"
  const { mode } = props
  return (
    <div className={cn(
      "flex min-h-[62px] w-full items-center gap-3.5 rounded-xl border border-input bg-card py-2.5 ps-3 pe-4",
      mode === "edit" && "border-primary ring-3 ring-accent",
    )}>
      <span className="grid size-[38px] shrink-0 place-items-center rounded-md bg-accent text-lg text-primary"><Icon name="link" /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {mode === "edit" ? (
          <>
            <label htmlFor={id} className="text-xs text-muted-foreground">{label}</label>
            <Input id={id} value={value} ref={props.ref} onValueChange={props.onValueChange} onBlur={props.onBlur} onKeyDown={props.onKeyDown} placeholder={props.placeholder} disabled={props.disabled}
              className={cn(valueStyle, "caret-primary outline-none placeholder:text-muted-foreground disabled:opacity-35")} />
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
    </div>
  )
}
