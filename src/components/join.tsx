import { cn } from "../lib/utils"

/** Raised card used for the home example, invitation, and connection screens. */
export const entryPanel = "overflow-hidden rounded-[16px] border border-input bg-card shadow-[0_24px_60px_-28px_rgb(15_23_42/25%)] dark:shadow-[0_24px_60px_-28px_rgb(0_0_0/45%)]"

export const helperText = "text-[13px] leading-normal text-muted-foreground"

export const eyebrow = "font-mono text-[11px] leading-[normal] tracking-[.1em] text-muted-foreground uppercase"

export const entryTitle = "text-[34px] leading-[1.1] font-medium tracking-[-0.03em]"

/** Two equal columns that stack on narrow screens. */
export const fieldPair = "grid grid-cols-2 max-[540px]:grid-cols-1"

/** Decorative 56px grid. The caller sets its mask and position through `className`. */
export function Grid({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn(
      "pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:56px_56px]",
      className,
    )} />
  )
}

/** Centered column for the create-room and room-unavailable screens. */
export const entryWidth = "mx-auto mt-[124px] mb-14 w-[min(calc(100%-48px),640px)] max-[800px]:mt-16"
