import type { CSSProperties, ReactNode } from "react"
import type { Voto } from "../domain/codigo-baralho"
import { cn } from "../lib/utils"

export function Metric({ label, value, caption, tone = "default" }: {
  label: string
  value: ReactNode
  caption?: string
  tone?: "default" | "accent"
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-[32px] leading-none font-medium tracking-[-0.035em] tabular-nums", tone === "accent" && "text-primary")}>{value}</span>
      {caption && <span className="text-xs text-muted-foreground">{caption}</span>}
    </div>
  )
}

export function VoteProgress({ count, total, label = `${count} de ${total} votaram`, pct }: {
  count: number
  total: number
  label?: string
  pct?: string
}) {
  const fraction = total > 0 ? count / total : 0
  return (
    <div className="flex w-full flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-xs text-muted-foreground">{pct ?? `${Math.round(fraction * 100)}%`}</span>
      </div>
      <div aria-hidden="true" className="flex gap-1">
        {Array.from({ length: Math.max(total, 1) }, (_, index) => (
          <i key={index} className={cn("h-1 min-w-0 flex-1 rounded-[2px] transition-colors duration-300 ease-out", index < count ? "bg-primary" : "bg-input")} />
        ))}
      </div>
    </div>
  )
}

export function logPosition(value: number, min: number, max: number): number {
  return min === max ? 50 : Math.log(value / min) / Math.log(max / min) * 100
}

export function ConsensusScale({ deck, counts, top = null, growDelay }: {
  deck: readonly Voto[]
  counts: Readonly<Partial<Record<Voto, number>>>
  top?: Voto | null
  /** Segundos até as barras começarem a subir; sem ele, aparecem já no lugar. */
  growDelay?: number
}) {
  if (!deck.length) return null
  const min = Math.min(...deck)
  const max = Math.max(...deck)
  const peak = Math.max(6, ...deck.map(value => counts[value] ?? 0))
  return (
    <div className="w-full px-6 font-mono" role="img" aria-label={`Distribuição dos votos. ${deck.map(value => `${value}: ${counts[value] ?? 0}${value === top ? " (mais votado)" : ""}`).join(", ")}.`}>
      <div aria-hidden="true" className="relative mb-8 h-[121px] border-b border-input">
        {deck.map((value, index) => {
          const count = counts[value] ?? 0
          const highlighted = value === top
          const grow = growDelay !== undefined && count > 0
          return (
            <div key={value} className="absolute bottom-0 flex w-9 -translate-x-1/2 flex-col items-center gap-1.5"
              style={{ left: `${logPosition(value, min, max)}%`, "--atraso-barra": `${(growDelay ?? 0) + index * 0.035}s` } as CSSProperties}>
              {count > 0 && <span className={cn("text-xs leading-none text-muted-foreground", highlighted && "font-semibold text-primary",
                grow && "motion-safe:animate-barra-numero")}>{count}</span>}
              <span className={cn("min-h-0.5 w-[min(36px,4vw)] origin-bottom rounded-t-sm bg-muted-foreground/28", highlighted && "bg-primary",
                grow && "motion-safe:animate-barra-cresce")} style={{ height: 96 * count / peak }} />
              <span className={cn("absolute top-[calc(100%+11px)] text-[13px] text-muted-foreground", highlighted && "font-semibold text-primary")}>{value}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const pillTones = {
  live: "bg-success shadow-[0_0_0_4px_color-mix(in_srgb,var(--success)_25%,transparent)]",
  pendente: "bg-muted-foreground",
  done: "bg-primary shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_25%,transparent)]",
  reconnecting: "bg-warning",
}

export function StatusPill({ tone = "live", label = tone === "reconnecting" ? "Reconectando…" : undefined }: {
  tone?: keyof typeof pillTones
  label?: string
}) {
  return (
    <div role={tone === "reconnecting" ? "status" : undefined} className={cn(
      "inline-flex h-8 items-center gap-2.5 rounded-full border bg-foreground/6 px-3.5 font-mono text-[13px]",
      tone === "reconnecting" && "flex w-full rounded-md border-warning/30 bg-warning/10",
    )}>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full transition-[background-color,box-shadow] duration-300", pillTones[tone], (tone === "live" || tone === "reconnecting") && "animate-led motion-reduce:animate-none")} />
      {label && <span key={label} className="motion-safe:animate-troca">{label}</span>}
    </div>
  )
}
