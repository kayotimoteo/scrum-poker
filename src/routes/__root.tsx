import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import { MotionConfig } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import stylesheet from '../styles.css?url'
import { Avisos } from '../components/toast'
import { iniciarTema, useTemaDocumento } from '../lib/tema'
import { habilitarSonsDaSala } from '../lib/sons-sala'

const obterOrigem = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin)

const titulo = 'Scrum Poker'
const descricao = 'Estimativas rápidas. Decisões em minutos. Crie uma sala e estime com seu time, sem cadastro.'
const imagemAlt = 'Scrum Poker. Estimativas rápidas. Decisões em minutos.'

export const Route = createRootRoute({
  loader: obterOrigem,
  head: ({ loaderData: origem, matches }) => {
    const imagem = `${origem}/og-scrum-poker.png`
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: titulo },
        { name: 'description', content: descricao },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'pt_BR' },
        { property: 'og:title', content: titulo },
        { property: 'og:description', content: descricao },
        { property: 'og:url', content: `${origem}${matches.at(-1)?.pathname ?? '/'}` },
        { property: 'og:image', content: imagem },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: imagemAlt },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: titulo },
        { name: 'twitter:description', content: descricao },
        { name: 'twitter:image', content: imagem },
        { name: 'twitter:image:alt', content: imagemAlt },
      ],
      links: [
        { rel: 'stylesheet', href: stylesheet },
        { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      ],
    }
  },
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
        <MotionConfig reducedMotion="user"><Avisos>{children}</Avisos></MotionConfig>
        <Scripts />
      </body>
    </html>
  )
}
