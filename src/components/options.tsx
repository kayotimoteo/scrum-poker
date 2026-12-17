import * as m from "../paraglide/messages.js"
import { useTranslate } from "../i18n/messages"
import { Radio } from "@base-ui/react/radio"
import { Switch } from "@base-ui/react/switch"
import { Toggle } from "@base-ui/react/toggle"
import type { ReactNode } from "react"
import { useId } from "react"
import { cn } from "../lib/utils"
import { focusVisible } from "./actions"
import { Icon } from "./icon"

export { RadioGroup } from "@base-ui/react/radio-group"

export function RoleOption({ role, description, icon, disabled }: {
  role: "Voter" | "Spectator"
  description?: string
  icon?: ReactNode
  disabled?: boolean
}) {
  const t = useTranslate()
  const voter = role === "Voter"
  return (
    <Radio.Root value={role} disabled={disabled} className={cn(
      "group flex flex-1 cursor-pointer items-start gap-3 rounded-xl border border-input bg-card p-3.5 text-start",
      "data-checked:border-primary data-checked:bg-accent data-checked:ring-3 data-checked:ring-accent",
      "data-disabled:cursor-default data-disabled:opacity-35", focusVisible,
    )}>
      <span className="grid size-8 shrink-0 place-items-center rounded-md border bg-secondary text-base text-muted-foreground group-data-checked:border-primary/40 group-data-checked:text-primary">
        {icon ?? <Icon name={voter ? "spade" : "eye"} />}
      </span>
      <span className="flex flex-1 flex-col gap-[3px]">
        <span className="text-sm font-semibold">{t(voter ? m.voter : m.spectator)}</span>
        <span className="text-[12.5px] leading-[1.45] text-muted-foreground">{description ?? (voter ? t(m.role_voter_help) : t(m.role_spectator_help))}</span>
      </span>
      <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-full border-[1.5px] border-input group-data-checked:border-[4.5px] group-data-checked:border-primary group-data-checked:bg-primary-foreground" />
    </Radio.Root>
  )
}

export function SegmentOption({ value, label, caption, disabled, compact }: {
  value: string | number
  label: ReactNode
  caption?: string
  disabled?: boolean
  compact?: boolean
}) {
  return (
    <Radio.Root value={value} disabled={disabled} className={cn(
      "group flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-sm hover:bg-card",
      compact ? "h-9 px-[18px]" : "h-[52px] flex-1 px-2.5",
      "data-checked:bg-card data-checked:text-primary data-checked:shadow-[0_0_0_1px_color-mix(in_srgb,var(--primary)_55%,transparent),0_1px_2px_rgba(15,23,42,.08)]",
      "data-disabled:cursor-default data-disabled:opacity-35", focusVisible,
    )}>
      <span className="text-[17px] font-medium tracking-[-0.02em] tabular-nums">{label}</span>
      {caption && <span className="font-mono text-[10px] text-muted-foreground group-data-checked:text-primary">{caption}</span>}
    </Radio.Root>
  )
}

const voteSizes = {
  lg: "h-[124px] w-[104px] text-[44px] [&>span:first-child]:top-2.5 [&>span:first-child]:left-3 [&>span:first-child]:text-[11px]",
  md: "h-[72px] w-16 text-[26px]",
  sm: "h-[62px] w-[50px] rounded-md text-[22px] [&>span:first-child]:top-[5px] [&>span:first-child]:left-1.5 [&>span:first-child]:text-[9px]",
}

export function VoteKey({ value, shortcut, size = "lg", selected = false, disabled, onSelectedChange, label, subdued, preview }: {
  value: number
  shortcut: string
  size?: keyof typeof voteSizes
  selected?: boolean
  disabled?: boolean
  label?: string
  subdued?: boolean
} & (
  | { preview: true; onSelectedChange?: never }
  | { preview?: false; onSelectedChange: (selected: boolean) => void }
)) {
  const t = useTranslate()
  const card = cn("relative grid shrink-0 place-items-center rounded-lg border border-input bg-card font-medium tracking-[-0.03em] tabular-nums shadow-[0_1px_2px_rgba(15,23,42,.05)]", voteSizes[size])
  if (preview) return <span className={card}>{value}</span>
  return (
    <Toggle pressed={selected} onPressedChange={onSelectedChange} disabled={disabled} aria-label={label ?? t(m.vote_card, { value })} aria-keyshortcuts={shortcut || undefined} className={cn(
      card, "group cursor-pointer motion-safe:transition-[translate,scale,background-color,border-color,color,box-shadow] motion-safe:duration-160 motion-safe:ease-[cubic-bezier(.23,1,.32,1)] enabled:active:scale-95 motion-reduce:translate-none! motion-reduce:scale-none! enabled:hover:-translate-y-0.5 enabled:hover:border-muted-foreground disabled:cursor-default disabled:opacity-35",
      "data-pressed:-translate-y-1.5 data-pressed:border-primary data-pressed:bg-accent data-pressed:text-primary data-pressed:ring-3 data-pressed:ring-accent data-pressed:enabled:hover:-translate-y-1.5 data-pressed:enabled:hover:border-primary",
      subdued && "opacity-35 enabled:hover:opacity-100 focus-visible:opacity-100", focusVisible,
    )}>
      <span aria-hidden="true" className="absolute top-1.5 left-2 font-mono text-[10px] font-normal tracking-normal text-muted-foreground group-data-pressed:text-primary">{shortcut}</span>
      <span>{value}</span>
    </Toggle>
  )
}

export function AwayToggle({
  checked, onCheckedChange, title, description, disabled,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  title?: string
  description?: string
  disabled?: boolean
}) {
  const t = useTranslate()
  title ??= t(m.be_right_back)
  description ??= t(m.away_help)
  const id = useId()
  return (
    <label className={cn("inline-flex items-start gap-3", disabled ? "opacity-35" : "cursor-pointer")}>
      <Switch.Root checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} aria-labelledby={id} aria-describedby={description ? `${id}-desc` : undefined}
        className={cn("group relative mt-px h-5 w-9 shrink-0 rounded-full bg-input data-checked:bg-primary", focusVisible)}>
        <Switch.Thumb className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,.25)] group-data-checked:left-[18px]" />
      </Switch.Root>
      <span className="flex flex-col gap-0.5">
        <span id={id} className="text-sm font-medium">{title}</span>
        {description && <span id={`${id}-desc`} className="text-[12.5px] leading-[1.45] text-muted-foreground">{description}</span>}
      </span>
    </label>
  )
}
