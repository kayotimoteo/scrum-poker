import { cn } from "../lib/utils"

/** Cartão elevado das telas de entrada: exemplo da home, convite e conexão. */
export const painelEntrada = "overflow-hidden rounded-[16px] border border-input bg-card shadow-[0_24px_60px_-28px_rgb(15_23_42/25%)] dark:shadow-[0_24px_60px_-28px_rgb(0_0_0/45%)]"

export const textoAjuda = "text-[13px] leading-normal text-muted-foreground"

export const sobretitulo = "font-mono text-[11px] leading-[normal] tracking-[.1em] text-muted-foreground uppercase"

export const tituloEntrada = "text-[34px] leading-[1.1] font-medium tracking-[-0.03em]"

/** Duas colunas iguais que viram uma só em telas estreitas. */
export const parDeCampos = "grid grid-cols-2 max-[540px]:grid-cols-1"

/** Grade decorativa de 56px atrás do conteúdo; `className` define a máscara e o posicionamento. */
export function Grade({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn(
      "pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:56px_56px]",
      className,
    )} />
  )
}

/** Coluna central das telas de criar sala e de sala indisponível. */
export const larguraEntrada = "mx-auto mt-[124px] mb-14 w-[min(calc(100%-48px),640px)] max-[800px]:mt-16"
