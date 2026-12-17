import { expect, test } from 'bun:test'
import { createMemoryHistory } from '@tanstack/react-router'
import { getRouter } from './router'

test('reconhece a página inicial e o Código da sala', () => {
  const router = getRouter()
  router.update({ history: createMemoryHistory() })

  expect(router.matchRoutes('/').at(-1)?.routeId).toBe('/')
  expect(router.matchRoutes('/s/ABC234').at(-1)?.params).toEqual({
    codigo: 'ABC234',
  })
})
