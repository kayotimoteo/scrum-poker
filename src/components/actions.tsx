import { useLocation } from "@tanstack/react-router"
import { localizedPath, pathLocale } from "../i18n/locale"
import * as m from "../paraglide/messages.js"
import { useTranslate } from "../i18n/messages"
import { Button } from "@base-ui/react/button"
import { Toggle } from "@base-ui/react/toggle"
import { Tooltip } from "@base-ui/react/tooltip"
import type { ComponentProps, ReactNode } from "react"
import { cn } from "../lib/utils"
import { Icon } from "./icon"

export const focusVisible = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

export function AppHeader({ center, actions, homeHref, className }: { center?: ReactNode; actions?: ReactNode; homeHref?: string; className?: string }) {
  const t = useTranslate()
  const locale = useLocation({ select: (location) => pathLocale(location.pathname) })
  const href = homeHref && locale ? localizedPath(homeHref, locale) : homeHref
  const Brand = homeHref ? "a" : "div"
  return (
    <header className={cn("flex h-16 w-full items-center gap-5 border-b bg-background px-7 text-foreground max-[540px]:gap-2 max-[540px]:px-4", className)}>
      <Brand href={href} className="flex shrink-0 items-center gap-2.5">
        <span aria-hidden="true" className="relative size-[22px]">
          <i className="absolute top-[3px] left-0 h-[18px] w-[13px] rounded-[3px] border-[1.5px] border-input" />
          <i className="absolute top-0 left-2 h-[18px] w-[13px] rounded-[3px] bg-primary" />
        </span>
        <span className="text-base font-semibold tracking-[-0.02em]">{t(m.brand)}</span>
      </Brand>
      <div className="flex min-w-0 flex-1 items-center gap-3.5">{center}</div>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </header>
  )
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd className={cn("inline-grid h-5 min-w-5 place-items-center rounded-[4px] border border-b-2 border-input bg-secondary px-[5px] font-mono text-[11px] leading-none font-medium text-muted-foreground", className)}>
      {children}
    </kbd>
  )
}

const actionTones = {
  primary: "bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(15,23,42,.12)] not-disabled:not-data-disabled:hover:brightness-106",
  secondary: "border-input bg-card text-foreground shadow-[0_1px_2px_rgba(15,23,42,.04)] not-disabled:not-data-disabled:hover:bg-secondary",
  ghost: "text-muted-foreground not-disabled:not-data-disabled:hover:bg-secondary not-disabled:not-data-disabled:hover:text-foreground",
}

const actionSizes = {
  sm: "h-8 px-3 text-[13px] [&_svg]:text-base",
  md: "h-10 px-4 text-sm [&_svg]:text-base",
  lg: "h-[46px] gap-2.5 px-5 text-[15px] [&_svg]:text-lg",
  icon: "size-9 p-0 [&_svg]:text-[17px]",
}

type ActionButtonProps = Omit<ComponentProps<typeof Button>, "children" | "className"> & {
  className?: string
  tone?: keyof typeof actionTones
  kbd?: string
  icon?: ReactNode
} & (
  | { size: "icon"; "aria-label": string; label?: never }
  | { size?: "sm" | "md" | "lg"; label: ReactNode }
)

export function ActionButton({ tone = "primary", size = "md", label, icon, kbd, className, ...props }: ActionButtonProps) {
  return (
    <Button {...props} className={cn(
      "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent leading-none font-medium tracking-[-0.005em] whitespace-nowrap disabled:cursor-default disabled:opacity-35",
      "transition-[background-color,color,filter,scale] duration-150 ease-out not-disabled:not-data-disabled:active:scale-97 motion-reduce:scale-none!",
      actionTones[tone], actionSizes[size], focusVisible, className,
    )}>
      {icon != null && <span className="inline-flex">{icon}</span>}
      {label != null && <span>{label}</span>}
      {kbd && <Kbd className={cn(
        "ms-1 -me-1.5 border-b font-medium",
        tone === "primary" ? "border-transparent bg-white/20 text-primary-foreground" : "bg-transparent",
        size === "icon" && "sr-only",
      )}>{kbd}</Kbd>}
    </Button>
  )
}

const toggleKinds = {
  hasQuestion: { label: m.has_question, kbd: "D", icon: "question", hint: m.has_question_hint },
  away: { label: m.be_right_back, kbd: "A", icon: "coffee", hint: m.be_right_back_hint },
  mute: { label: m.muted, kbd: "M", icon: "speaker", hint: null },
} as const

type StatusToggleProps = {
  kind?: keyof typeof toggleKinds
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  label?: ReactNode
  kbd?: string
  disabled?: boolean
}

export function StatusToggle({ kind = "hasQuestion", pressed, onPressedChange, label, kbd, disabled }: StatusToggleProps) {
  const t = useTranslate()
  const defaults = toggleKinds[kind]
  const shortcut = kbd ?? defaults.kbd
  const toggle = (
    <Toggle pressed={pressed} onPressedChange={onPressedChange} disabled={disabled} aria-label={typeof label === "string" ? label : t(defaults.label)} className={cn(
      "inline-flex h-[34px] cursor-pointer items-center gap-2 rounded-full border border-input bg-card ps-3 pe-2 text-[13px] font-medium whitespace-nowrap enabled:hover:bg-secondary disabled:cursor-default disabled:opacity-35",
      "data-pressed:border-primary/45 data-pressed:bg-accent data-pressed:text-primary data-pressed:enabled:hover:bg-accent",
      "transition-[background-color,border-color,color,scale] duration-150 ease-out enabled:active:scale-96 motion-reduce:scale-none!",
      focusVisible,
    )}>
      <Icon name={kind === "mute" && pressed ? "speaker-slash" : defaults.icon} className="text-[15px]" />
      {label ?? t(defaults.label)}
      {shortcut && <Kbd className={cn("h-[18px] min-w-[18px] border-b bg-transparent px-1 text-[10px] font-normal", pressed && "border-primary/35 text-primary")}>{shortcut}</Kbd>}
    </Toggle>
  )
  if (!defaults.hint) return toggle
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={400} render={toggle} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={8} className="z-50">
          <Tooltip.Popup className={cn(
            "max-w-[260px] rounded-md border border-input bg-popover px-2.5 py-1.5 text-[12.5px] leading-[1.4] text-popover-foreground shadow-md",
            "origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:opacity-0 data-instant:transition-none motion-reduce:scale-none!",
          )}>
            {t(defaults.hint)}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function MuteToggle(props: Omit<StatusToggleProps, "kind">) {
  return <StatusToggle {...props} kind="mute" />
}
