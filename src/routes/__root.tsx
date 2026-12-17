import { createRootRoute, HeadContent, Link, Scripts, useLocation } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader, getRequestUrl, setResponseHeader } from '@tanstack/react-start/server'
import { MotionConfig } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import stylesheet from '../styles.css?url'
import { Notifications } from '../components/toast'
import { initializeTheme, useDocumentTheme } from '../lib/theme'
import { enableRoomSounds } from '../lib/room-sounds'
import { defaultLocale, pathLocale, resolveLocale, savedLocale, type Locale } from '../i18n/locale'
import { LocaleContext, useTranslate } from '../i18n/messages'
import * as m from '../paraglide/messages.js'

const getDocumentData = createIsomorphicFn()
  .server(() => {
    setResponseHeader('Vary', 'Cookie, Accept-Language')
    return {
      origin: getRequestUrl().origin,
      locale: resolveLocale('/', savedLocale(getRequestHeader('cookie') ?? ''), getRequestHeader('accept-language')),
    }
  })
  .client(() => ({
    origin: window.location.origin,
    locale: resolveLocale('/', savedLocale(document.cookie), navigator.languages?.join(',') || navigator.language),
  }))

function documentLocale(pathname: string, negotiated: Locale = defaultLocale): Locale {
  return pathname.startsWith('/dev/') ? defaultLocale : pathLocale(pathname) ?? negotiated
}

export const Route = createRootRoute({
  loader: getDocumentData,
  head: ({ loaderData, matches }) => {
    const source = loaderData?.origin ?? ''
    const pathname = matches.at(-1)?.pathname ?? '/'
    const locale = documentLocale(pathname, loaderData?.locale)
    const title = m.brand({}, { locale })
    const description = m.meta_description({}, { locale })
    const imageAlt = m.meta_image_alt({}, { locale })
    const image = `${source}/${locale === 'pt-BR' ? 'og-scrum-poker.png' : 'og-scrum-poker-en.png'}`
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: locale === 'pt-BR' ? 'pt_BR' : 'en_US' },
        { property: 'og:locale:alternate', content: locale === 'pt-BR' ? 'en_US' : 'pt_BR' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: `${source}${pathname}` },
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
  notFoundComponent: () => <DocumentMessage />,
  errorComponent: () => <DocumentMessage error />,
})

function RootDocument({ children }: { children: ReactNode }) {
  const data = Route.useLoaderData()
  const pathname = useLocation({ select: (location) => location.pathname })
  const locale = documentLocale(pathname, data?.locale)
  useDocumentTheme()
  useEffect(enableRoomSounds, [])
  return (
    <html lang={locale} data-theme="tech" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
        <HeadContent />
      </head>
      <body>
        <LocaleContext.Provider value={locale}>
          <MotionConfig reducedMotion="user"><Notifications>{children}</Notifications></MotionConfig>
        </LocaleContext.Provider>
        <Scripts />
      </body>
    </html>
  )
}

function DocumentMessage({ error = false }: { error?: boolean }) {
  const t = useTranslate()
  const locale = useLocation({ select: (location) => pathLocale(location.pathname) })
  return <main className="mx-auto max-w-xl p-8">
    <h1 className="mb-4 text-2xl font-semibold">{t(error ? m.unexpected_error : m.not_found)}</h1>
    <Link to="/{-$locale}" params={{ locale }} className="text-primary underline">{t(m.back_home)}</Link>
  </main>
}
