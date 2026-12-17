import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import stylesheet from '../styles.css?url'
import { iniciarTema, useTemaDocumento } from '../lib/tema'
import { habilitarSonsDaSala } from '../lib/sons-sala'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Scrum Poker' },
    ],
    links: [{ rel: 'stylesheet', href: stylesheet }],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: ReactNode }) {
  useTemaDocumento()
  useEffect(habilitarSonsDaSala, [])
  return (
    <html lang="pt-BR" data-theme="tech" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: iniciarTema }} />
        <HeadContent />
      </head>
      <body>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
        <Scripts />
      </body>
    </html>
  )
}
