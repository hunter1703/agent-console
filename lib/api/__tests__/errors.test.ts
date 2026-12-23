import { describe, it, expect, beforeEach, vi } from 'vitest'
import { APIError, get } from '../client'
import { getErrorMessage } from '../errors'

describe('API plain-English error parsing and mapping (S9)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('parses backend { code, message } body and maps 401/403/404/5xx safely in client.ts', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: '401', message: 'JWT expired' }), { status: 401 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: '403', message: 'Forbidden resource' }), { status: 403 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: '404', message: 'Conversation abc not found' }), {
          status: 404,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: '500',
            message: 'NullPointerException at ConversationRestAPI.java:42',
          }),
          { status: 500 }
        )
      )

    vi.stubGlobal('fetch', fetchMock)

    await expect(get('/v1/test-401')).rejects.toMatchObject({
      status: 401,
      code: '401',
      message: 'Please sign in again',
    })
    await expect(get('/v1/test-403')).rejects.toMatchObject({
      status: 403,
      code: '403',
      message: "You don't have access to this",
    })
    await expect(get('/v1/test-404')).rejects.toMatchObject({
      status: 404,
      code: '404',
      message: 'This chat no longer exists',
    })
    await expect(get('/v1/test-500', { retries: 1 })).rejects.toMatchObject({
      status: 500,
      code: '500',
      message: 'Something went wrong on our side. Please try again.',
    })
  })

  it('maps APIError codes cleanly in getErrorMessage and strips raw JSON/stack traces for non-admins', () => {
    expect(getErrorMessage(new APIError('Unauthorized', 401)).message).toBe('Please sign in again')
    expect(getErrorMessage(new APIError('Forbidden', 403)).message).toBe(
      "You don't have access to this"
    )
    expect(getErrorMessage(new APIError('Missing', 404)).message).toBe(
      'This chat no longer exists'
    )
    expect(getErrorMessage(new APIError('Gateway error', 503)).message).toBe(
      'Something went wrong on our side. Please try again.'
    )
    expect(
      getErrorMessage(new APIError('Conflict', 409), {
        conflictMessage: 'Too late — the assistant has already read it',
      }).message
    ).toBe('Too late — the assistant has already read it')

    const traceError = new Error(
      'java.lang.IllegalStateException: Failed\n\tat ConversationHandler.handle(File.java:18)'
    )
    expect(getErrorMessage(traceError).message).toBe('Something went wrong. Please try again.')
    expect(getErrorMessage(traceError, { isAdmin: true }).message).toContain(
      'IllegalStateException'
    )

    const jsonError = new Error('{"timestamp":"2026-12-23","error":"Internal"}')
    expect(getErrorMessage(jsonError).message).toBe('Something went wrong. Please try again.')
  })
})
