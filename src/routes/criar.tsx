import { createFileRoute, redirect } from "@tanstack/react-router"

// Preserve bookmarks and links to the original room creation URL.
export const Route = createFileRoute("/criar")({
  beforeLoad: () => {
    throw redirect({ to: "/create", replace: true })
  },
})
