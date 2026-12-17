import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import { MotionConfig } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import stylesheet from '../styles.css?url'
import { Notifications } from '../components/toast'
import { initializeTheme, useDocumentTheme } from '../lib/theme'
import { enableRoomSounds } from '../lib/room-sounds'

const getOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin)

const title = 'Scrum Poker'
const description = 'Quick estimates. Decisions in minutes. Create a room and estimate with your team. No sign-up required.'
const imageAlt = 'Scrum Poker. Quick estimates. Decisions in minutes.'

export const Route = createRootRoute({
  loader: getOrigin,
  head: ({ loaderData: source, matches }) => {
    const image = `${source}/og-scrum-poker.png`
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'en_US' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: `${source}${matches.at(-1)?.pathname ?? '/'}` },
        { property: 'og:image', content: image },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: imageAlt },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: image },
        { name: 'twitter:image:alt', content: imageAlt },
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
  useDocumentTheme()
  useEffect(enableRoomSounds, [])
  return (
    <html lang="en-US" data-theme="tech" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
        <HeadContent />
      </head>
      <body>
        <MotionConfig reducedMotion="user"><Notifications>{children}</Notifications></MotionConfig>
        <Scripts />
      </body>
    </html>
  )
}
