import { createFileRoute, notFound, redirect } from "@tanstack/react-router"

// Preserve the original development gallery URL.
export const Route = createFileRoute("/dev/componentes")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
    throw redirect({ to: "/dev/components", replace: true })
  },
})
