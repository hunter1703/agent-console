import { describe, it, expect, beforeEach } from 'vitest'
import { claimOneTimeCelebration, resetCelebrationsForTest } from '../celebrations'

describe('claimOneTimeCelebration', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
        length: 0,
        key: () => null,
      },
    })
    resetCelebrationsForTest()
  })

  it('claims a milestone once and skips subsequent calls', () => {
    expect(claimOneTimeCelebration('first_task_completed')).toBe(true)
    expect(claimOneTimeCelebration('first_task_completed')).toBe(false)
    expect(claimOneTimeCelebration('all_approvals_cleared')).toBe(true)
  })
})
