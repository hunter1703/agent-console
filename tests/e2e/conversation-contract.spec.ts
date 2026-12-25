import { test, expect, type Page } from '@playwright/test'
import {
  createDeferred,
  fulfillJson,
  fulfillSse,
  setupMockBackend,
  type AguiFixtureEvent,
  type MockConversationRecord,
} from './helpers/mockBackend'

async function enableDarkMode(page: Page) {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => {
    window.localStorage.setItem('theme', 'dark')
  })
}

async function runNormalChatFlow(page: Page) {
  const gate = createDeferred()
  let streamCallCount = 0

  const conv: MockConversationRecord = {
    id: 'conv-normal-1',
    name: 'Untitled Conversation',
    agentId: 'social',
    createdTime: '2026-12-24T10:00:00Z',
    updatedTime: '2026-12-24T10:00:00Z',
  }

  await setupMockBackend(page, {
    conversations: [conv],
    onInvoke: async ({ callIndex, route }) => {
      if (callIndex === 1) {
        // Emit RUN_STARTED with no assistant text yet so "Thinking…" stays visible until stream releases
        await fulfillSse(
          route,
          [
            { type: 'RUN_STARTED', runId: 'run-1', threadId: conv.id, rawEvent: { author: 'social' } },
            { type: 'TEXT_MESSAGE_START', messageId: 'u-1', role: 'user', runId: 'run-1' },
            { type: 'TEXT_MESSAGE_END', messageId: 'u-1', content: 'Draft a Diwali offer', runId: 'run-1' },
          ],
          { 'X-Message-Id': 'u-1' }
        )
        return
      }

      // Second turn answers immediately so we verify Try again appears on the LAST answer only
      await fulfillSse(
        route,
        [
          { type: 'RUN_STARTED', runId: 'run-2', threadId: conv.id, rawEvent: { author: 'social' } },
          { type: 'TEXT_MESSAGE_START', messageId: 'u-2', role: 'user', runId: 'run-2' },
          { type: 'TEXT_MESSAGE_END', messageId: 'u-2', content: 'Make it shorter', runId: 'run-2' },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-00000002-aaaa1111-1',
            role: 'assistant',
            runId: 'run-2',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-00000002-aaaa1111-1',
            delta: 'Short festive promo ready!',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-00000002-aaaa1111-1',
            rawEvent: { author: 'social' },
          },
          { type: 'RUN_FINISHED', runId: 'run-2', rawEvent: { author: 'social' } },
        ],
        { 'X-Message-Id': 'u-2' }
      )
    },
    onStream: async ({ route }) => {
      streamCallCount += 1
      if (streamCallCount === 1) {
        await gate.promise
      }
      await fulfillSse(route, [
        { type: 'RUN_STARTED', runId: 'run-1', threadId: conv.id, rawEvent: { author: 'social' } },
        {
          type: 'TEXT_MESSAGE_START',
          messageId: 'msg-00000001-aaaa1111-2',
          role: 'assistant',
          runId: 'run-1',
          rawEvent: { author: 'social' },
        },
        {
          type: 'TEXT_MESSAGE_CHUNK',
          messageId: 'msg-00000001-aaaa1111-2',
          delta: 'Here is a warm Diwali offer for your customers!',
          rawEvent: { author: 'social' },
        },
        {
          type: 'TEXT_MESSAGE_END',
          messageId: 'msg-00000001-aaaa1111-2',
          rawEvent: { author: 'social' },
        },
        { type: 'RUN_FINISHED', runId: 'run-1', rawEvent: { author: 'social' } },
      ])
    },
  })

  try {
    await page.goto('/chat?agent=social')
    const composer = page.getByPlaceholder('Ask anything...')
    await expect(composer).toBeVisible()

    await composer.fill('Draft a Diwali offer')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.getByText('Thinking…')).toBeVisible()

    gate.resolve()

    await expect(
      page.getByText('Here is a warm Diwali offer for your customers!')
    ).toBeVisible()
    await expect(page.getByText('Thinking…')).toHaveCount(0)

    const assistantMessages = page.locator('[data-role="assistant"]')
    await expect(assistantMessages).toHaveCount(1)
    await expect(assistantMessages.first().getByRole('button', { name: 'Copy answer' })).toBeVisible()
    await expect(assistantMessages.first().getByRole('button', { name: 'Share answer' })).toBeVisible()
    await expect(assistantMessages.first().getByRole('button', { name: 'Try again' })).toBeVisible()

    // Turn 2: Try again must stay only on the latest answer
    await composer.fill('Make it shorter')
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByText('Short festive promo ready!')).toBeVisible()

    await expect(assistantMessages).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Copy answer' })).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Share answer' })).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(1)
    await expect(assistantMessages.first().getByRole('button', { name: 'Try again' })).toHaveCount(0)
    await expect(assistantMessages.last().getByRole('button', { name: 'Try again' })).toBeVisible()
  } finally {
    gate.resolve()
  }
}

async function runFailureAndRetryFlow(page: Page) {
  let invokeAttempt = 0
  await setupMockBackend(page, {
    conversations: [
      {
        id: 'conv-fail-1',
        name: 'Untitled Conversation',
        agentId: 'social',
        createdTime: '2026-12-24T10:00:00Z',
        updatedTime: '2026-12-24T10:00:00Z',
      },
    ],
    onInvoke: async ({ route }) => {
      invokeAttempt += 1
      if (invokeAttempt === 1) {
        await fulfillSse(
          route,
          [
            { type: 'RUN_STARTED', runId: 'run-fail', threadId: 'conv-fail-1', rawEvent: { author: 'social' } },
            { type: 'TEXT_MESSAGE_START', messageId: 'u-f1', role: 'user', runId: 'run-fail' },
            { type: 'TEXT_MESSAGE_END', messageId: 'u-f1', content: 'Check holiday timings', runId: 'run-fail' },
            { type: 'RUN_ERROR', message: 'Backend worker busy', rawEvent: { runId: 'run-fail' } },
          ],
          { 'X-Message-Id': 'u-f1' }
        )
        return
      }

      await fulfillSse(
        route,
        [
          { type: 'RUN_STARTED', runId: 'run-ok', threadId: 'conv-fail-1', rawEvent: { author: 'social' } },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-00000003-bbbb2222-1',
            role: 'assistant',
            runId: 'run-ok',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-00000003-bbbb2222-1',
            delta: 'Recovered answer after retry!',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-00000003-bbbb2222-1',
            rawEvent: { author: 'social' },
          },
          { type: 'RUN_FINISHED', runId: 'run-ok', rawEvent: { author: 'social' } },
        ],
        { 'X-Message-Id': 'u-f2' }
      )
    },
  })

  await page.goto('/chat?agent=social')
  await page.getByPlaceholder('Ask anything...').fill('Check holiday timings')
  await page.getByRole('button', { name: 'Send message' }).click()

  const failedCard = page.getByTestId('failed-reply-card')
  await expect(failedCard).toBeVisible()
  await expect(
    failedCard.getByText("Sorry, I couldn't finish that answer.")
  ).toBeVisible()

  await failedCard.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Recovered answer after retry!')).toBeVisible()
  await expect(failedCard).toHaveCount(0)
  expect(invokeAttempt).toBe(2)
}

test.describe('Conversation Backend Contract E2E (R7)', () => {
  test('1. Sessions page lists Conversation records without status/parentSessionId and maps Untitled Conversation to New chat', async ({
    page,
  }) => {
    await setupMockBackend(page, {
      conversations: [
        {
          id: 'conv-1',
          name: 'Untitled Conversation',
          agentId: 'social',
          createdTime: '2026-12-24T10:00:00Z',
          updatedTime: '2026-12-24T10:05:00Z',
        },
        {
          id: 'conv-2',
          name: 'Summer clearance promo',
          agentId: 'social',
          createdTime: '2026-12-24T09:00:00Z',
          updatedTime: '2026-12-24T09:30:00Z',
        },
      ],
    })

    await page.goto('/sessions')
    await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible()
    await expect(page.getByText('New chat')).toBeVisible()
    await expect(page.getByText('Summer clearance promo')).toBeVisible()
    await expect(page.getByText('Untitled Conversation')).toHaveCount(0)
  })

  test('2. Normal chat shows Thinking… while streaming, then Copy, Share, and Try again on last answer only', async ({
    page,
  }) => {
    await runNormalChatFlow(page)
  })

  test('3. Failure shows FailedReplyCard on RUN_ERROR and Try again re-sends', async ({ page }) => {
    await runFailureAndRetryFlow(page)
  })

  test('4. Hides system messages, correction, rejected_response, collapses compaction to one divider, and ignores keep_alive', async ({
    page,
  }) => {
    const conv: MockConversationRecord = {
      id: 'conv-internals',
      name: 'Hidden internals check',
      agentId: 'social',
      createdTime: '2026-12-24T10:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }
    const events: AguiFixtureEvent[] = [
      { type: 'RUN_STARTED', runId: 'run-int', threadId: conv.id, rawEvent: { author: 'social' } },
      {
        type: 'TEXT_MESSAGE_START',
        messageId: 'sys-secret-1',
        role: 'system',
        runId: 'run-int',
      },
      {
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'sys-secret-1',
        delta: 'INTERNAL SYSTEM POLICY SECRET',
      },
      { type: 'TEXT_MESSAGE_END', messageId: 'sys-secret-1' },
      {
        type: 'CUSTOM',
        name: 'correction',
        value: { correctionType: 'policy', code: 'C1', message: 'INTERNAL_CORRECTION_DETAIL' },
      },
      {
        type: 'CUSTOM',
        name: 'rejected_response',
        value: { text: 'INTERNAL_REJECTED_DRAFT' },
      },
      {
        type: 'CUSTOM',
        name: 'compaction',
        value: { summary: 'INTERNAL_COMPACTION_SUMMARY_1' },
      },
      {
        type: 'CUSTOM',
        name: 'compaction',
        value: { summary: 'INTERNAL_COMPACTION_SUMMARY_2' },
      },
      {
        type: 'CUSTOM',
        name: 'keep_alive',
        value: { timestamp: Date.now() },
      },
      { type: 'TEXT_MESSAGE_START', messageId: 'u-visible-1', role: 'user', runId: 'run-int' },
      {
        type: 'TEXT_MESSAGE_END',
        messageId: 'u-visible-1',
        content: 'What is our weekend offer?',
        runId: 'run-int',
      },
      {
        type: 'TEXT_MESSAGE_START',
        messageId: 'msg-00000004-cccc3333-1',
        role: 'assistant',
        runId: 'run-int',
        rawEvent: { author: 'social' },
      },
      {
        type: 'TEXT_MESSAGE_CHUNK',
        messageId: 'msg-00000004-cccc3333-1',
        delta: 'Flat 20% off this weekend!',
        rawEvent: { author: 'social' },
      },
      { type: 'TEXT_MESSAGE_END', messageId: 'msg-00000004-cccc3333-1', rawEvent: { author: 'social' } },
      { type: 'RUN_FINISHED', runId: 'run-int', rawEvent: { author: 'social' } },
    ]

    await setupMockBackend(page, {
      conversations: [conv],
      onStream: async ({ route }) => {
        await fulfillSse(route, events)
      },
    })

    await page.goto(`/chat?session=${conv.id}`)

    await expect(page.getByText('Flat 20% off this weekend!')).toBeVisible()
    await expect(page.getByText('INTERNAL SYSTEM POLICY SECRET')).toHaveCount(0)
    await expect(page.getByText('INTERNAL_CORRECTION_DETAIL')).toHaveCount(0)
    await expect(page.getByText('INTERNAL_REJECTED_DRAFT')).toHaveCount(0)
    await expect(page.getByText('INTERNAL_COMPACTION_SUMMARY_1')).toHaveCount(0)
    await expect(page.getByTestId('compaction-divider')).toHaveCount(1)
    await expect(
      page.getByText('Earlier messages were summarised to keep this chat fast')
    ).toBeVisible()
  })

  test('5. Stop calls /stop, shows Stopping…, keeps partial answer, and never shows FailedReplyCard', async ({
    page,
  }) => {
    const streamGate = createDeferred()
    const conv: MockConversationRecord = {
      id: 'conv-stop-1',
      name: 'Untitled Conversation',
      agentId: 'social',
      createdTime: '2026-12-24T10:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }

    const backend = await setupMockBackend(page, {
      conversations: [conv],
      onInvoke: async ({ route }) => {
        await fulfillSse(
          route,
          [
            { type: 'RUN_STARTED', runId: 'run-s1', threadId: conv.id, rawEvent: { author: 'social' } },
            { type: 'TEXT_MESSAGE_START', messageId: 'u-s1', role: 'user', runId: 'run-s1' },
            { type: 'TEXT_MESSAGE_END', messageId: 'u-s1', content: 'Write a long brochure', runId: 'run-s1' },
            {
              type: 'TEXT_MESSAGE_START',
              messageId: 'msg-00000005-dddd4444-1',
              role: 'assistant',
              runId: 'run-s1',
              rawEvent: { author: 'social' },
            },
            {
              type: 'TEXT_MESSAGE_CHUNK',
              messageId: 'msg-00000005-dddd4444-1',
              delta: 'Here is part one before stopping.',
              rawEvent: { author: 'social' },
            },
          ],
          { 'X-Message-Id': 'u-s1' }
        )
      },
      onStop: async ({ route }) => {
        await route.fulfill({ status: 204 })
      },
      onStream: async ({ route }) => {
        await streamGate.promise
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-s1', threadId: conv.id, rawEvent: { author: 'social' } },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-00000005-dddd4444-2',
            role: 'assistant',
            runId: 'run-s1',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-00000005-dddd4444-2',
            delta: 'Here is part one before stopping.',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-00000005-dddd4444-2',
            rawEvent: { author: 'social' },
          },
          { type: 'RUN_FINISHED', runId: 'run-s1', rawEvent: { author: 'social' } },
        ])
      },
    })

    try {
      await page.goto('/chat?agent=social')
      await page.getByPlaceholder('Ask anything...').fill('Write a long brochure')
      await page.getByRole('button', { name: 'Send message' }).click()

      // Wait until the backend conversation has started and partial output has arrived before clicking Stop
      await expect(page.getByText('Here is part one before stopping.')).toBeVisible()
      const stopBtn = page.getByRole('button', { name: 'Stop the answer' })
      await expect(stopBtn).toBeVisible()
      await stopBtn.click()

      await expect(page.getByText('Stopping…')).toBeVisible()
      streamGate.resolve()

      await expect(page.getByText('Here is part one before stopping.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible()
      await expect(page.getByTestId('failed-reply-card')).toHaveCount(0)
      expect(backend.calls.stops.some((u) => u.includes('/v1/conversation/conv-stop-1/stop'))).toBe(true)
    } finally {
      streamGate.resolve()
    }
  })

  test('6. Queued message shows Waiting chip + Take back (204 removes message, 409 shows friendly toast)', async ({
    page,
  }) => {
    const streamGate = createDeferred()
    let unsendCallCount = 0
    const conv: MockConversationRecord = {
      id: 'conv-queue-1',
      name: 'Queue flow',
      agentId: 'social',
      createdTime: '2026-12-24T10:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }

    const backend = await setupMockBackend(page, {
      conversations: [conv],
      onInvoke: async ({ callIndex, route }) => {
        if (callIndex === 1) {
          await fulfillSse(
            route,
            [
              { type: 'RUN_STARTED', runId: 'run-q1', threadId: conv.id, rawEvent: { author: 'social' } },
              { type: 'TEXT_MESSAGE_START', messageId: 'u-first', role: 'user', runId: 'run-q1' },
              { type: 'TEXT_MESSAGE_END', messageId: 'u-first', content: 'First prompt', runId: 'run-q1' },
            ],
            { 'X-Message-Id': 'u-first' }
          )
          return
        }

        const msgId = `u-queued-${callIndex}`
        await fulfillSse(route, [], { 'X-Message-Id': msgId })
      },
      onStream: async ({ route }) => {
        await streamGate.promise
        await fulfillSse(route, [{ type: 'RUN_FINISHED', runId: 'run-q1', rawEvent: { author: 'social' } }])
      },
      onUnsend: async ({ route }) => {
        unsendCallCount += 1
        if (unsendCallCount === 1) {
          await route.fulfill({ status: 204 })
        } else {
          await fulfillJson(route, 409, { code: '409', message: 'Already started' })
        }
      },
    })

    try {
      await page.goto('/chat?agent=social')
      const composer = page.getByPlaceholder('Ask anything...')
      await composer.fill('First prompt')
      await page.getByRole('button', { name: 'Send message' }).click()
      await expect(page.getByText('Thinking…')).toBeVisible()

      // Queue follow-up #1 -> Take back succeeds with 204
      await composer.fill('Queued message one')
      await page.getByRole('button', { name: 'Send message' }).click()

      await expect(page.getByText('Waiting — will be sent after the current answer')).toBeVisible()
      await expect(page.getByText('Queued message one')).toBeVisible()
      await page.getByRole('button', { name: 'Take back queued message' }).click()

      await expect(page.getByText('Queued message one')).toHaveCount(0)
      await expect(page.getByTestId('queued-message-chip')).toHaveCount(0)

      // Queue follow-up #2 -> Take back hits 409 -> toast appears
      await composer.fill('Queued message two')
      await page.getByRole('button', { name: 'Send message' }).click()
      await expect(page.getByTestId('queued-message-chip')).toBeVisible()
      await page.getByRole('button', { name: 'Take back queued message' }).click()

      await expect(
        page.getByText('Too late — the assistant has already read it')
      ).toBeVisible()
      await expect(page.getByTestId('queued-message-chip')).toHaveCount(0)
      expect(backend.calls.unsends).toHaveLength(2)
    } finally {
      streamGate.resolve()
    }
  })

  test('7. Legacy backend 404 fallback loads stream from /v1/session/... and hides Stop after 404 from /stop', async ({
    page,
  }) => {
    const legacyGate = createDeferred()
    let streamCount = 0
    const conv: MockConversationRecord = {
      id: 'conv-legacy-1',
      name: 'Legacy chat',
      agentId: 'social',
      createdTime: '2026-12-24T10:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }

    const backend = await setupMockBackend(page, {
      legacyBackend: true,
      conversations: [conv],
      onStream: async ({ route }) => {
        streamCount += 1
        if (streamCount === 1) {
          await fulfillSse(route, [
            { type: 'RUN_STARTED', runId: 'run-leg-1', threadId: conv.id, rawEvent: { author: 'social' } },
            {
              type: 'TEXT_MESSAGE_START',
              messageId: 'u-leg-1',
              role: 'user',
              runId: 'run-leg-1',
            },
            {
              type: 'TEXT_MESSAGE_END',
              messageId: 'u-leg-1',
              content: 'Running task on legacy server',
              runId: 'run-leg-1',
            },
            {
              type: 'TEXT_MESSAGE_START',
              messageId: 'msg-00000007-eeee5555-1',
              role: 'assistant',
              runId: 'run-leg-1',
              rawEvent: { author: 'social' },
            },
            {
              type: 'TEXT_MESSAGE_CHUNK',
              messageId: 'msg-00000007-eeee5555-1',
              delta: 'Still working on legacy backend…',
              rawEvent: { author: 'social' },
            },
          ])
          return
        }
        await legacyGate.promise
        await fulfillSse(route, [])
      },
    })

    try {
      await page.goto(`/chat?session=${conv.id}`)

      await expect(page.getByText('Still working on legacy backend…')).toBeVisible()
      expect(
        backend.calls.streams.some((u) => u.includes('/v1/conversation/conv-legacy-1/stream'))
      ).toBe(true)
      expect(
        backend.calls.streams.some((u) => u.includes('/v1/session/conv-legacy-1/stream'))
      ).toBe(true)

      const stopBtn = page.getByRole('button', { name: 'Stop the answer' })
      await expect(stopBtn).toBeVisible()
      await stopBtn.click()

      // /stop returns 404 on legacyBackend -> Stop button hides permanently for this session
      await expect(page.getByRole('button', { name: 'Stop the answer' })).toHaveCount(0)
    } finally {
      legacyGate.resolve()
    }
  })

  test('8. Dark mode at 390px phone viewport passes normal chat and failure/retry flows', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await enableDarkMode(page)
    await runNormalChatFlow(page)
    await expect(page.locator('html')).toHaveClass(/dark/)

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )
    expect(noHorizontalOverflow).toBe(true)

    await runFailureAndRetryFlow(page)
  })
})

async function runInvoke503RetryFlow(page: Page) {
  let invokeAttempt = 0
  const backend = await setupMockBackend(page, {
    onInvoke: async ({ route }) => {
      invokeAttempt += 1
      if (invokeAttempt <= 2) {
        await fulfillJson(route, 503, { code: '503', message: 'Restarting' })
        return
      }
      await fulfillSse(
        route,
        [
          {
            type: 'RUN_STARTED',
            runId: 'run-503-ok',
            threadId: 'conv-503-1',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'u-503-1',
            role: 'user',
            runId: 'run-503-ok',
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'u-503-1',
            content: 'Check Diwali offer',
            runId: 'run-503-ok',
          },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-503-a1',
            role: 'assistant',
            runId: 'run-503-ok',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-503-a1',
            delta: 'Flat 25% off on sweets!',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-503-a1',
            rawEvent: { author: 'social' },
          },
          { type: 'RUN_FINISHED', runId: 'run-503-ok', rawEvent: { author: 'social' } },
        ],
        { 'X-Message-Id': 'u-503-1' }
      )
    },
  })

  await page.goto('/chat?agent=social')
  await page.getByPlaceholder('Ask anything...').fill('Check Diwali offer')
  await page.getByRole('button', { name: 'Send message' }).click()

  await expect(page.getByTestId('user-message-sending')).toHaveText('Sending…')
  await expect(page.getByText('Flat 25% off on sweets!')).toBeVisible({ timeout: 15000 })
  await expect(page.getByTestId('user-message-sending')).toHaveCount(0)
  await expect(page.locator('[data-role="user"]')).toHaveCount(1)

  const sentIds = backend.calls.invokes.map(
    (entry) => ((entry.body.messages as Array<{ id: string }>) || [])[0]?.id
  )
  expect(sentIds).toHaveLength(3)
  expect(new Set(sentIds).size).toBe(1)
}

async function runMidAnswerReconnectFlow(page: Page) {
  const gate = createDeferred()
  const conv: MockConversationRecord = {
    id: 'conv-reconn-1',
    name: 'Store hours check',
    agentId: 'social',
    createdTime: '2026-12-25T10:00:00Z',
    updatedTime: '2026-12-25T10:00:00Z',
  }

  await setupMockBackend(page, {
    conversations: [conv],
    onInvoke: async ({ route }) => {
      await fulfillSse(
        route,
        [
          { type: 'RUN_STARTED', runId: 'run-rec-1', threadId: conv.id, rawEvent: { author: 'social' } },
          { type: 'TEXT_MESSAGE_START', messageId: 'u-rec-1', role: 'user', runId: 'run-rec-1' },
          { type: 'TEXT_MESSAGE_END', messageId: 'u-rec-1', content: 'What time do we open?', runId: 'run-rec-1' },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-rec-a1',
            role: 'assistant',
            runId: 'run-rec-1',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-rec-a1',
            delta: 'The store opens at ',
            rawEvent: { author: 'social' },
          },
        ],
        { 'X-Message-Id': 'u-rec-1' }
      )
    },
    onStream: async ({ route }) => {
      await gate.promise
      await fulfillSse(route, [
        { type: 'RUN_STARTED', runId: 'run-rec-1', threadId: conv.id, rawEvent: { author: 'social' } },
        { type: 'TEXT_MESSAGE_START', messageId: 'u-rec-1', role: 'user', runId: 'run-rec-1' },
        { type: 'TEXT_MESSAGE_END', messageId: 'u-rec-1', content: 'What time do we open?', runId: 'run-rec-1' },
        {
          type: 'TEXT_MESSAGE_START',
          messageId: 'msg-rec-a1',
          role: 'assistant',
          runId: 'run-rec-1',
          rawEvent: { author: 'social' },
        },
        {
          type: 'TEXT_MESSAGE_CHUNK',
          messageId: 'msg-rec-a1',
          delta: 'The store opens at ',
          rawEvent: { author: 'social' },
        },
        {
          type: 'TEXT_MESSAGE_CHUNK',
          messageId: 'msg-rec-a1',
          delta: '9 AM daily.',
          rawEvent: { author: 'social' },
        },
        {
          type: 'TEXT_MESSAGE_END',
          messageId: 'msg-rec-a1',
          rawEvent: { author: 'social' },
        },
        { type: 'RUN_FINISHED', runId: 'run-rec-1', rawEvent: { author: 'social' } },
      ])
    },
  })

  try {
    await page.goto('/chat?agent=social')
    await page.getByPlaceholder('Ask anything...').fill('What time do we open?')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.getByText('The store opens at')).toBeVisible()
    await expect(page.getByTestId('reconnecting-pill')).toHaveText('Reconnecting…')
    await expect(page.getByTestId('failed-reply-card')).toHaveCount(0)

    gate.resolve()

    await expect(page.getByText('The store opens at 9 AM daily.')).toBeVisible()
    await expect(page.getByTestId('reconnecting-pill')).toHaveCount(0)
    await expect(page.getByTestId('failed-reply-card')).toHaveCount(0)

    const assistantText = await page.locator('[data-role="assistant"]').first().innerText()
    const matches = assistantText.match(/The store opens at/g) ?? []
    expect(matches).toHaveLength(1)
  } finally {
    gate.resolve()
  }
}

test.describe('Resilience & Form Radio Contract E2E (T5)', () => {
  test('1. Model form with RADIO field shows option buttons and sends chosen value on Save', async ({
    page,
  }) => {
    let savedModelBody: Record<string, unknown> | null = null

    await setupMockBackend(page, {
      onSchema: async ({ assetType, route }) => {
        if (assetType === 'Model') {
          await fulfillJson(route, 200, {
            schema: {
              type: 'object',
              required: ['name', 'tone'],
              properties: {
                name: { type: 'string' },
                tone: { type: 'string' },
              },
            },
            layout: {
              steps: [
                {
                  id: 'basics',
                  label: 'Basics',
                  order: 1,
                  sections: [{ id: 'main', label: 'Details', order: 1 }],
                },
              ],
              fields: {
                '/name': {
                  label: 'Name',
                  widget: 'TEXT',
                  step: 'basics',
                  section: 'main',
                  order: 1,
                  access: { create: 'REQUIRED', edit: 'EDITABLE', view: 'READ_ONLY' },
                  currentAccess: 'REQUIRED',
                },
                '/tone': {
                  label: 'Reply Tone',
                  widget: 'RADIO',
                  step: 'basics',
                  section: 'main',
                  order: 2,
                  access: { create: 'REQUIRED', edit: 'EDITABLE', view: 'READ_ONLY' },
                  currentAccess: 'REQUIRED',
                  options: ['Friendly', 'Detailed', 'Short'],
                },
              },
            },
          })
          return
        }
        await fulfillJson(route, 200, { schema: { type: 'object' }, layout: { fields: {} } })
      },
      onCreateModel: async ({ body, route }) => {
        savedModelBody = body
        await fulfillJson(route, 200, { id: 'model-new-1', ...body })
      },
    })

    await page.goto('/models/new')

    await expect(page.getByRole('radiogroup', { name: /Reply Tone/i })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Friendly' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Detailed' })).toBeVisible()

    await page.getByPlaceholder('Name').fill('Shop Assistant Model')
    await page.getByRole('radio', { name: 'Detailed' }).click()
    await page.getByRole('button', { name: 'Save' }).click()

    await expect.poll(() => savedModelBody).toMatchObject({
      name: 'Shop Assistant Model',
      tone: 'Detailed',
    })
  })

  test('2. /invoke returns 503 twice then succeeds -> Sending… shows, answer appears, one user message', async ({
    page,
  }) => {
    await runInvoke503RetryFlow(page)
  })

  test('3. /invoke always fails -> Not sent + Retry -> Retry succeeds after mock recovers', async ({
    page,
  }) => {
    let invokeCount = 0
    const backend = await setupMockBackend(page, {
      onInvoke: async ({ route }) => {
        invokeCount += 1
        if (invokeCount <= 4) {
          await fulfillJson(route, 500, { code: '500', message: 'Crash' })
          return
        }
        await fulfillSse(
          route,
          [
            {
              type: 'RUN_STARTED',
              runId: 'run-recov',
              threadId: 'conv-fail-retry',
              rawEvent: { author: 'social' },
            },
            {
              type: 'TEXT_MESSAGE_START',
              messageId: 'a-recov',
              role: 'assistant',
              runId: 'run-recov',
              rawEvent: { author: 'social' },
            },
            {
              type: 'TEXT_MESSAGE_CHUNK',
              messageId: 'a-recov',
              delta: 'Billing note saved!',
              rawEvent: { author: 'social' },
            },
            { type: 'TEXT_MESSAGE_END', messageId: 'a-recov', rawEvent: { author: 'social' } },
            { type: 'RUN_FINISHED', runId: 'run-recov', rawEvent: { author: 'social' } },
          ],
          { 'X-Message-Id': 'u-billing-1' }
        )
      },
    })

    await page.goto('/chat?agent=social')
    await page.getByPlaceholder('Ask anything...').fill('Save my billing note')
    await page.getByRole('button', { name: 'Send message' }).click()

    const failedStatus = page.getByTestId('user-message-failed')
    await expect(failedStatus).toBeVisible({ timeout: 20000 })
    await expect(failedStatus.getByText('Not sent')).toBeVisible()
    await expect(page.getByTestId('failed-reply-card')).toHaveCount(0)

    await failedStatus.getByRole('button', { name: 'Retry' }).click()

    await expect(page.getByText('Billing note saved!')).toBeVisible()
    await expect(page.getByTestId('user-message-failed')).toHaveCount(0)
    await expect(page.locator('[data-role="user"]')).toHaveCount(1)

    const sentIds = backend.calls.invokes.map(
      (entry) => ((entry.body.messages as Array<{ id: string }>) || [])[0]?.id
    )
    expect(sentIds).toHaveLength(5)
    expect(new Set(sentIds).size).toBe(1)
  })

  test('4. Stream drops mid-answer -> Reconnecting… pill appears -> answer completes with no duplicate text', async ({
    page,
  }) => {
    await runMidAnswerReconnectFlow(page)
  })

  test('5. Untitled conversation shows a title made from its first user message in header and sidebar', async ({
    page,
  }) => {
    const conv: MockConversationRecord = {
      id: 'conv-untitled-msg-1',
      name: 'Untitled Conversation',
      agentId: 'social',
      createdTime: '2026-12-25T10:00:00Z',
      updatedTime: '2026-12-25T10:05:00Z',
    }

    await setupMockBackend(page, {
      conversations: [conv],
      onStream: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-u1', threadId: conv.id, rawEvent: { author: 'social' } },
          { type: 'TEXT_MESSAGE_START', messageId: 'u-first-1', role: 'user', runId: 'run-u1' },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'u-first-1',
            content: 'Create a festive WhatsApp status for Diwali weekend sale',
            runId: 'run-u1',
          },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'a-first-1',
            role: 'assistant',
            runId: 'run-u1',
            rawEvent: { author: 'social' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'a-first-1',
            delta: 'Here is a Diwali status for your customers.',
            rawEvent: { author: 'social' },
          },
          { type: 'TEXT_MESSAGE_END', messageId: 'a-first-1', rawEvent: { author: 'social' } },
          { type: 'RUN_FINISHED', runId: 'run-u1', rawEvent: { author: 'social' } },
        ])
      },
    })

    await page.goto(`/chat?session=${conv.id}`)

    const expectedTitle = 'Create a festive WhatsApp status for Diwali…'
    await expect(page.getByRole('heading', { name: expectedTitle })).toBeVisible()
    await page.getByRole('button', { name: 'Open sidebar' }).click()
    await expect(page.getByTestId('recent-session').filter({ hasText: expectedTitle })).toBeVisible()
    await expect(page.getByText('Untitled Conversation')).toHaveCount(0)
  })

  test('6. Flows 2 (503 retry) and 4 (mid-answer reconnect) pass at 390px in dark mode', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await enableDarkMode(page)

    await runInvoke503RetryFlow(page)
    await expect(page.locator('html')).toHaveClass(/dark/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    ).toBe(true)

    await runMidAnswerReconnectFlow(page)
    await expect(page.locator('html')).toHaveClass(/dark/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    ).toBe(true)
  })
})
