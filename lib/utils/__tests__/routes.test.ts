import { describe, it, expect } from 'vitest'
import { isChatOrSessionRoute, matchesRoutePrefix } from '../routes'

describe('matchesRoutePrefix', () => {
  it('matches exact route and nested child paths', () => {
    expect(matchesRoutePrefix('/session', '/session')).toBe(true)
    expect(matchesRoutePrefix('/session/abc-123', '/session')).toBe(true)
    expect(matchesRoutePrefix('/chat', '/chat')).toBe(true)
    expect(matchesRoutePrefix('/chat/agent-1', '/chat')).toBe(true)
  })

  it('does not match distinct routes that merely share a string prefix', () => {
    expect(matchesRoutePrefix('/sessions', '/session')).toBe(false)
    expect(matchesRoutePrefix('/sessions/123', '/session')).toBe(false)
    expect(matchesRoutePrefix('/chat-demo', '/chat')).toBe(false)
  })

  it('handles null and undefined pathnames', () => {
    expect(matchesRoutePrefix(null, '/session')).toBe(false)
    expect(matchesRoutePrefix(undefined, '/session')).toBe(false)
    expect(matchesRoutePrefix('', '/session')).toBe(false)
  })
})

describe('isChatOrSessionRoute', () => {
  it('returns true for chat and single-session routes', () => {
    expect(isChatOrSessionRoute('/chat')).toBe(true)
    expect(isChatOrSessionRoute('/chat/agent-1')).toBe(true)
    expect(isChatOrSessionRoute('/session')).toBe(true)
    expect(isChatOrSessionRoute('/session/session-123')).toBe(true)
  })

  it('returns false for sessions list and other top-level pages', () => {
    expect(isChatOrSessionRoute('/sessions')).toBe(false)
    expect(isChatOrSessionRoute('/dashboard')).toBe(false)
    expect(isChatOrSessionRoute('/agents')).toBe(false)
    expect(isChatOrSessionRoute('/models')).toBe(false)
    expect(isChatOrSessionRoute('/connections')).toBe(false)
    expect(isChatOrSessionRoute('/chat-demo')).toBe(false)
  })
})
