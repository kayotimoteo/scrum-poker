import { expect, test } from 'bun:test'
import { createMemoryHistory } from '@tanstack/react-router'
import { getRouter } from './router'

test('recognizes the home page and room code', () => {
  const router = getRouter()
  router.update({ history: createMemoryHistory() })

  expect(router.matchRoutes('/').at(-1)?.routeId).toBe('/{-$locale}/')
  expect(router.matchRoutes('/s/ABC234').at(-1)?.params).toMatchObject({ code: 'ABC234' })
})

test('recognizes both locale prefixes and retains existing creation routes', () => {
  const router = getRouter()
  router.update({ history: createMemoryHistory() })

  expect(router.matchRoutes('/pt-BR').at(-1)?.params).toMatchObject({ locale: 'pt-BR' })
  expect(router.matchRoutes('/en/s/ABC234').at(-1)?.params).toEqual({ locale: 'en', code: 'ABC234' })
  expect(router.matchRoutes('/pt-BR/create').at(-1)?.routeId).toBe('/{-$locale}/create')
  expect(router.matchRoutes('/create').at(-1)?.routeId).toBe('/{-$locale}/create')
  expect(router.matchRoutes('/criar').at(-1)?.routeId).toBe('/{-$locale}/criar')
  expect(router.matchRoutes('/fr').at(-1)?.routeId).toBe('__root__')
})
