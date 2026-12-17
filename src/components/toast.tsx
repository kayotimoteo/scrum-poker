import { Toast } from "@base-ui/react/toast"
import type { ReactNode } from "react"
import { cn } from "../lib/utils"
import { Icon } from "./icon"

/**
 * Avisos passageiros da aplicação. O gerenciador é global para que um aviso disparado antes de
 * navegar (ex.: "link copiado" ao criar a sala) continue na tela depois da troca de rota.
 */
export const avisos = Toast.createToastManager()

type TipoAviso = "sucesso" | "erro"

export function avisar(tipo: TipoAviso, title: string, description?: string) {
  avisos.add({ type: tipo, title, description, priority: tipo === "erro" ? "high" : "low", timeout: tipo === "erro" ? 6000 : 3500 })
}

/**
 * Aviso de um estado que dura (ex.: reconectando): fica na tela até a função devolvida ser chamada.
 * Mora no rodapé, por cima da página, para não empurrar o conteúdo quando aparece e some.
 */
export function avisarEnquanto(title: string, description?: string) {
  const id = avisos.add({ type: "andamento", title, description, priority: "low", timeout: 0 })
  return () => avisos.close(id)
}

export function Avisos({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={avisos} limit={3}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed inset-x-0 bottom-6 z-60 mx-auto flex w-[min(calc(100%-32px),380px)] flex-col-reverse items-center gap-2 outline-none">
          <ListaAvisos />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}

/** Empilham no rodapé, entram subindo e saem descendo ou arrastados para baixo. */
const raizAviso = [
  "w-full rounded-xl border border-input bg-popover px-3.5 py-3 text-popover-foreground select-none",
  "shadow-[0_12px_32px_-12px_rgb(0_0_0/.45),0_2px_6px_-2px_rgb(0_0_0/.2)]",
  "translate-y-[var(--toast-swipe-movement-y,0px)] transition-[translate,scale,opacity] duration-220 ease-[cubic-bezier(.23,1,.32,1)] data-swiping:transition-none",
  "data-starting-style:translate-y-3 data-starting-style:scale-98 data-starting-style:opacity-0",
  "data-ending-style:translate-y-[calc(var(--toast-swipe-movement-y,0px)+12px)] data-ending-style:opacity-0 data-ending-style:duration-160",
  "motion-reduce:translate-none! motion-reduce:scale-none!",
].join(" ")

function ListaAvisos() {
  const { toasts } = Toast.useToastManager()
  return toasts.map((toast) => (
    <Toast.Root key={toast.id} toast={toast} swipeDirection="down" className={raizAviso}>
      <Toast.Content className="flex items-start gap-2.5">
        <IconeAviso tipo={toast.type} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Toast.Title className="text-sm font-medium" />
          <Toast.Description className="text-[13px] leading-[18px] text-muted-foreground" />
        </div>
      </Toast.Content>
    </Toast.Root>
  ))
}

function IconeAviso({ tipo }: { tipo?: string }) {
  if (tipo === "andamento") return <span aria-hidden="true" className="mt-px flex size-[18px] shrink-0 items-center justify-center">
    <span className="size-2 animate-led rounded-full bg-warning motion-reduce:animate-none" />
  </span>
  return <Icon name={tipo === "erro" ? "warning" : "check"} weight="fill"
    className={cn("mt-px size-[18px] shrink-0", tipo === "erro" ? "text-destructive" : "text-success")} />
}
