import { parseLocaleParams } from "../i18n/locale"
import { createFileRoute, redirect } from "@tanstack/react-router"

// Preserve bookmarks and links to the original room creation URL.
export const Route = createFileRoute("/{-$locale}/criar")({
  params: { parse: (params) => parseLocaleParams(params) },
  beforeLoad: ({ params: { locale }, location }) => {
    throw redirect({ to: "/{-$locale}/create", params: { locale }, search: location.search, replace: true })
  },
})
