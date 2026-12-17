import { createFileRoute, lazyRouteComponent, notFound } from "@tanstack/react-router"

export const Route = createFileRoute("/dev/components")({
  beforeLoad: () => {
    if (import.meta.env.PROD) throw notFound()
  },
  component: import.meta.env.DEV
    ? lazyRouteComponent(() => import("../dev/components"), "ComponentGallery")
    : undefined,
})
