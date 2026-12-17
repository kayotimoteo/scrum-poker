import { Toast } from "@base-ui/react/toast"
import type { ReactNode } from "react"
import { cn } from "../lib/utils"
import { Icon } from "./icon"

/**
 * The global manager keeps transient notifications visible across navigation,
 * including the link-copy confirmation after creating a room.
 */
export const notifications = Toast.createToastManager()

type NotificationKind = "success" | "error"

export function notify(kind: NotificationKind, title: string, description?: string) {
  notifications.add({ type: kind, title, description, priority: kind === "error" ? "high" : "low", timeout: kind === "error" ? 6000 : 3500 })
}

/**
 * Show a persistent notification until the returned function is called.
 * It overlays the bottom of the page to avoid shifting the content.
 */
export function notifyUntilDismissed(title: string, description?: string) {
  const id = notifications.add({ type: "in-progress", title, description, priority: "low", timeout: 0 })
  return () => notifications.close(id)
}

export function Notifications({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={notifications} limit={3}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed inset-x-0 bottom-6 z-60 mx-auto flex w-[min(calc(100%-32px),380px)] flex-col-reverse items-center gap-2 outline-none">
          <NotificationList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}

/** Notifications stack at the bottom and slide out when dismissed or swiped down. */
const rootNotification = [
  "w-full rounded-xl border border-input bg-popover px-3.5 py-3 text-popover-foreground select-none",
  "shadow-[0_12px_32px_-12px_rgb(0_0_0/.45),0_2px_6px_-2px_rgb(0_0_0/.2)]",
  "translate-y-[var(--toast-swipe-movement-y,0px)] transition-[translate,scale,opacity] duration-220 ease-[cubic-bezier(.23,1,.32,1)] data-swiping:transition-none",
  "data-starting-style:translate-y-3 data-starting-style:scale-98 data-starting-style:opacity-0",
  "data-ending-style:translate-y-[calc(var(--toast-swipe-movement-y,0px)+12px)] data-ending-style:opacity-0 data-ending-style:duration-160",
  "motion-reduce:translate-none! motion-reduce:scale-none!",
].join(" ")

function NotificationList() {
  const { toasts } = Toast.useToastManager()
  return toasts.map((toast) => (
    <Toast.Root key={toast.id} toast={toast} swipeDirection="down" className={rootNotification}>
      <Toast.Content className="flex items-start gap-2.5">
        <NotificationIcon kind={toast.type} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Toast.Title className="text-sm font-medium" />
          <Toast.Description className="text-[13px] leading-[18px] text-muted-foreground" />
        </div>
      </Toast.Content>
    </Toast.Root>
  ))
}

function NotificationIcon({ kind }: { kind?: string }) {
  if (kind === "in-progress") return <span aria-hidden="true" className="mt-px flex size-[18px] shrink-0 items-center justify-center">
    <span className="size-2 animate-led rounded-full bg-warning motion-reduce:animate-none" />
  </span>
  return <Icon name={kind === "error" ? "warning" : "check"} weight="fill"
    className={cn("mt-px size-[18px] shrink-0", kind === "error" ? "text-destructive" : "text-success")} />
}
