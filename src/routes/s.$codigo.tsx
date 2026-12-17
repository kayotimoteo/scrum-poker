import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/s/$codigo')({ component: Sala })

function Sala() {
  const { codigo } = Route.useParams()

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-semibold">Sala {codigo}</h1>
    </main>
  )
}
