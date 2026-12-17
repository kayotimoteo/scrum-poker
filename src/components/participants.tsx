import { motion } from "motion/react"
import { cn } from "../lib/utils"
import { ActionButton } from "./actions"
import { Icon } from "./icon"

const ledColors = {
  voted: "bg-success",
  pendente: "bg-warning",
  tenhoDuvida: "bg-primary",
  jaVolto: "border-[1.5px] border-muted-foreground",
  disconnected: "border-[1.5px] border-muted-foreground",
  revealed: "bg-input",
} as const

const tileStatuses = {
  voted: "votou",
  pendente: "pendente",
  tenhoDuvida: "tem uma dúvida",
  jaVolto: "já volto",
  disconnected: "Desconectado",
  revealed: "",
}

type Identity = { name: string; initials: string }

type ParticipantTileProps = Identity & {
  you?: boolean
  disconnected?: boolean
  voteFeedback?: number | null
  revealDelay?: number
} & (
  | { state: Exclude<keyof typeof ledColors, "revealed">; value?: never; flag?: never }
  | { state: "revealed"; value: number | null; flag?: "none" | "consensus" | "outlier" }
)

export function ParticipantTile({ name, initials, you, disconnected, state, value, flag = "none", voteFeedback, revealDelay }: ParticipantTileProps) {
  const status = disconnected ? "disconnected" : state
  const subdued = status === "jaVolto" || status === "disconnected"
  const text = status !== "revealed" ? tileStatuses[status] : { none: "", consensus: "no consenso", outlier: "fora da curva" }[flag]
  const statusColor = { voted: "", pendente: "text-warning", tenhoDuvida: "text-primary", jaVolto: "", disconnected: "", revealed: flag === "consensus" ? "text-primary" : flag === "outlier" ? "text-warning" : "" }[status]
  const cardBack = "h-9 w-[26px] rounded-[5px] border border-primary/35 bg-accent"
  const face = <span className={cn("text-[34px] leading-[.9] font-medium tracking-[-0.04em] tabular-nums", flag === "consensus" && "text-primary")}>{value ?? "—"}</span>
  return (
    <div className={cn(
      "flex min-h-32 flex-col justify-between gap-[18px] rounded-xl border border-input bg-card p-4",
      subdued && "border-dashed bg-secondary",
      status === "tenhoDuvida" && "border-primary/40",
      flag === "outlier" && "border-warning/50",
    )}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[11px] font-medium", you && "bg-primary text-primary-foreground", subdued && "opacity-60")}>{initials}</span>
        <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", subdued && "opacity-60")}>{name}{you && " (você)"}</span>
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full transition-colors duration-300", ledColors[status])} />
      </div>
      <div key={voteFeedback} className={cn("flex items-end justify-between gap-2.5", voteFeedback != null && "motion-safe:animate-vote-feedback")}>
        {state === "revealed" ? (
          revealDelay === undefined ? face : (
            <span className="perspective-[400px]">
              <motion.span className="grid items-end justify-items-start transform-3d" initial={{ rotateY: 0, y: 0, scale: 1 }}
                animate={{ rotateY: 180, y: [0, -8, 0], scale: [1, 1.08, 1] }}
                transition={{ duration: 0.42, delay: revealDelay, ease: [0.645, 0.045, 0.355, 1] }}>
                <span aria-hidden="true" className={cn("col-start-1 row-start-1 backface-hidden", cardBack)} />
                <span className="col-start-1 row-start-1 min-w-[26px] origin-center rotate-y-180 backface-hidden">{face}</span>
              </motion.span>
            </span>
          )
        ) : status === "voted" || status === "pendente" ? (
          <span aria-hidden="true" className={cn(cardBack, status === "pendente" ? "border-[1.5px] border-dashed border-input bg-transparent" : "motion-safe:animate-carta-pousa")} />
        ) : (
          <Icon name={status === "tenhoDuvida" ? "question" : status === "jaVolto" ? "coffee" : "wifi-slash"} className={cn("text-2xl motion-safe:animate-troca", status === "tenhoDuvida" ? "text-primary" : "text-muted-foreground opacity-55")} />
        )}
        {text && <span key={text} className={cn("text-end font-mono text-[11px] text-muted-foreground motion-safe:animate-troca", statusColor)}>{text}</span>}
      </div>
    </div>
  )
}

const memberStatuses = {
  voted: { text: "votou", mark: "size-[7px] bg-success" },
  pendente: { text: "pendente", mark: "size-[7px] bg-warning" },
  tenhoDuvida: { text: "tem dúvida", icon: "question" },
  jaVolto: { text: "já volto", icon: "coffee" },
  disconnected: { text: "Desconectado", icon: "wifi-slash" },
  espectador: { text: "Espectador", mark: "size-[5px] border-[1.5px] border-muted-foreground" },
} as const

export function MemberRow({ name, initials, status, onRemove, voteFeedback }: Identity & {
  status: keyof typeof memberStatuses
  onRemove?: () => void
  voteFeedback?: number | null
}) {
  const details = memberStatuses[status]
  const subdued = (status === "jaVolto" || status === "disconnected") && "opacity-55"
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b py-2.5">
      <span aria-hidden="true" className={cn("grid size-[30px] shrink-0 place-items-center rounded-full bg-secondary font-mono text-[10.5px] font-medium", status === "espectador" && "border border-dashed border-input bg-transparent", subdued)}>{initials}</span>
      <span className={cn("min-w-0 flex-1 truncate text-[13.5px] font-medium", subdued)}>{name}</span>
      <span key={voteFeedback} className={cn("inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground", status === "tenhoDuvida" && "text-primary", voteFeedback != null && "motion-safe:animate-vote-feedback")}>
        {"icon" in details ? <Icon name={details.icon} className="text-xs" /> : <span aria-hidden="true" className={cn("rounded-full", details.mark)} />}
        {details.text}
      </span>
      {onRemove && <ActionButton tone="ghost" size="sm" label="Remover da sala" aria-label={`Remover ${name} da sala`} onClick={onRemove} />}
    </div>
  )
}
