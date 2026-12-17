import { expect, test } from 'bun:test'
import { createMemoryHistory } from '@tanstack/react-router'
import { getRouter } from './router'

test('recognizes the home page and room code', () => {
  const router = getRouter()
  router.update({ history: createMemoryHistory() })

  expect(router.matchRoutes('/').at(-1)?.routeId).toBe('/')
  expect(router.matchRoutes('/s/ABC234').at(-1)?.params).toEqual({
    code: 'ABC234',
  })
})
