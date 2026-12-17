import { describe, it, expect } from 'vitest'
import { isAdminUser } from '../roles'

describe('isAdminUser', () => {
  it('returns true when roleIds includes an admin role', () => {
    expect(isAdminUser(['admin'])).toBe(true)
    expect(isAdminUser(['user', 'ROLE_ADMIN'])).toBe(true)
    expect(isAdminUser(['super_admin'])).toBe(true)
  })

  it('returns false for standard users or empty roles', () => {
    expect(isAdminUser(['user', 'member'])).toBe(false)
    expect(isAdminUser([])).toBe(false)
    expect(isAdminUser(null)).toBe(false)
    expect(isAdminUser(undefined)).toBe(false)
  })

  it('checks user.role fallback when provided', () => {
    expect(isAdminUser([], { id: 'u1', role: 'admin' })).toBe(true)
    expect(isAdminUser([], { id: 'u2', role: 'member' })).toBe(false)
  })
})
