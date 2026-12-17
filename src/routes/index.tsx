import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Inicio })

function Inicio() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-semibold">Scrum Poker</h1>
    </main>
  )
}
