/**
 * Chat Interface E2E Tests
 *
 * Verified against the mocked Agent Engine backend contract
 * (messaging, SSE streaming, tool execution, planning, interrupts, multi-turn replay).
 */

import { test, expect } from '@playwright/test'
import {
  fulfillJson,
  fulfillSse,
  setupMockBackend,
  type MockAgentRecord,
  type MockConversationRecord,
} from './helpers/mockBackend'

const CHAT_AGENTS: MockAgentRecord[] = [
  {
    id: 'story_agent',
    name: 'Story Agent',
    description: 'Writes a complete, polished short story from your prompt.',
    createdTime: '2026-12-20T09:00:00Z',
    updatedTime: '2026-12-24T09:00:00Z',
  },
]

test.describe('Chat Interface', () => {
  test('should display chat interface with all components', async ({ page }) => {
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.goto('/chat?agent=story_agent')

    await expect(page).toHaveTitle(/Chat with Story Agent/)
    await expect(page.getByRole('heading', { name: 'Chat with Story' })).toBeVisible()
    await expect(page.getByPlaceholder('Ask anything...')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible()
  })

  test('should send message and receive response', async ({ page }) => {
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(
          route,
          [
            {
              type: 'RUN_STARTED',
              runId: 'run-chat-1',
              threadId: 'conv-chat-1',
              rawEvent: { author: 'story_agent' },
            },
            { type: 'TEXT_MESSAGE_START', messageId: 'u-1', role: 'user', runId: 'run-chat-1' },
            {
              type: 'TEXT_MESSAGE_END',
              messageId: 'u-1',
              content: 'Tell me a short story',
              runId: 'run-chat-1',
            },
            {
              type: 'TEXT_MESSAGE_START',
              messageId: 'msg-10000001-aaaa1111-1',
              role: 'assistant',
              runId: 'run-chat-1',
              rawEvent: { author: 'story_agent' },
            },
            {
              type: 'TEXT_MESSAGE_CHUNK',
              messageId: 'msg-10000001-aaaa1111-1',
              delta: 'Once upon a time a friendly shopkeeper opened his doors at dawn.',
              rawEvent: { author: 'story_agent' },
            },
            {
              type: 'TEXT_MESSAGE_END',
              messageId: 'msg-10000001-aaaa1111-1',
              rawEvent: { author: 'story_agent' },
            },
            { type: 'RUN_FINISHED', runId: 'run-chat-1', rawEvent: { author: 'story_agent' } },
          ],
          { 'X-Message-Id': 'u-1' }
        )
      },
    })

    await page.goto('/chat?agent=story_agent')
    const composer = page.getByPlaceholder('Ask anything...')
    await composer.fill('Tell me a short story')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.getByTestId('message-list').getByText('Tell me a short story')).toBeVisible()
    await expect(
      page.getByText('Once upon a time a friendly shopkeeper opened his doors at dawn.')
    ).toBeVisible()
  })

  test('should handle different story prompts with distinct responses', async ({ page }) => {
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      onInvoke: async ({ callIndex, route }) => {
        const reply =
          callIndex === 1
            ? 'The knight crossed the quiet valley under a silver moon.'
            : 'The inventor tuned the clockwork lantern until it glowed bright amber.'
        const msgId = `msg-1000000${callIndex}-bbbb1111-1`
        await fulfillSse(
          route,
          [
            {
              type: 'RUN_STARTED',
              runId: `run-p-${callIndex}`,
              threadId: 'conv-prompts',
              rawEvent: { author: 'story_agent' },
            },
            {
              type: 'TEXT_MESSAGE_START',
              messageId: msgId,
              role: 'assistant',
              runId: `run-p-${callIndex}`,
              rawEvent: { author: 'story_agent' },
            },
            {
              type: 'TEXT_MESSAGE_CHUNK',
              messageId: msgId,
              delta: reply,
              rawEvent: { author: 'story_agent' },
            },
            {
              type: 'TEXT_MESSAGE_END',
              messageId: msgId,
              rawEvent: { author: 'story_agent' },
            },
            {
              type: 'RUN_FINISHED',
              runId: `run-p-${callIndex}`,
              rawEvent: { author: 'story_agent' },
            },
          ],
          { 'X-Message-Id': `u-p-${callIndex}` }
        )
      },
    })

    await page.goto('/chat?agent=story_agent')
    const composer = page.getByPlaceholder('Ask anything...')
    await composer.fill('Write about a knight')
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(
      page.getByText('The knight crossed the quiet valley under a silver moon.')
    ).toBeVisible()

    await composer.fill('Write about an inventor')
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(
      page.getByText('The inventor tuned the clockwork lantern until it glowed bright amber.')
    ).toBeVisible()
  })

  test('should display tool execution behind friendly progress card', async ({ page }) => {
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-t1', threadId: 'conv-t1', rawEvent: { author: 'story_agent' } },
          {
            type: 'TOOL_CALL_START',
            toolCallId: 'tc-search-1',
            toolCallName: 'brave_search',
            runId: 'run-t1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TOOL_CALL_ARGS',
            toolCallId: 'tc-search-1',
            delta: JSON.stringify({ query: 'Diwali lighting ideas' }),
          },
          {
            type: 'TOOL_CALL_END',
            toolCallId: 'tc-search-1',
            arguments: JSON.stringify({ query: 'Diwali lighting ideas' }),
          },
          {
            type: 'TOOL_CALL_RESULT',
            toolCallId: 'tc-search-1',
            messageId: 'tr-1',
            content: JSON.stringify({ results: [{ title: 'Shop lighting guide', url: 'https://example.com' }] }),
          },
          { type: 'RUN_FINISHED', runId: 'run-t1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Search lighting ideas')
    await page.getByRole('button', { name: 'Send message' }).click()

    const progressCard = page.getByTestId('plain-progress-card').first()
    await expect(progressCard).toBeVisible()
    await expect(progressCard).toContainText(/searching the web|found/i)
    await progressCard.getByRole('button', { name: /show details/i }).click()
    await expect(progressCard.getByRole('button', { name: /hide details/i })).toBeVisible()
    await expect(page.getByText('Shop lighting guide')).toBeVisible()
  })

  test('should display planning cards when agent creates plans', async ({ page }) => {
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-pl1', threadId: 'conv-pl1', rawEvent: { author: 'story_agent' } },
          {
            type: 'TOOL_CALL_START',
            toolCallId: 'tc-plan-1',
            toolCallName: 'create_plan',
            runId: 'run-pl1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TOOL_CALL_END',
            toolCallId: 'tc-plan-1',
            arguments: JSON.stringify({
              title: 'Festive Campaign Plan',
              goal: 'Prepare 3 posts',
              tasks: [{ name: 'Draft post copy', goal: 'Write warm copy', status: 'IN_PROGRESS' }],
            }),
          },
          {
            type: 'TOOL_CALL_RESULT',
            toolCallId: 'tc-plan-1',
            messageId: 'tr-pl1',
            content: JSON.stringify({
              createdPlan: {
                planId: 'tc-plan-1',
                title: 'Festive Campaign Plan',
                goal: 'Prepare 3 posts',
                tasks: [{ name: 'Draft post copy', goal: 'Write warm copy', status: 'IN_PROGRESS' }],
              },
            }),
          },
          { type: 'RUN_FINISHED', runId: 'run-pl1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Make a festive plan')
    await page.getByRole('button', { name: 'Send message' }).click()

    const progressCard = page.getByTestId('plain-progress-card').first()
    await expect(progressCard).toBeVisible()
    await progressCard.getByRole('button', { name: /show details/i }).click()
    await expect(page.getByText('Festive Campaign Plan')).toBeVisible()
    await expect(page.getByText('Draft post copy')).toBeVisible()
  })

  test('should handle confirmation requests', async ({ page }) => {
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-c1', threadId: 'conv-c1', rawEvent: { author: 'story_agent' } },
          {
            type: 'CUSTOM',
            name: 'interrupt_requested',
            value: {
              interruptId: 'int-chat-1',
              question: 'Post this to Instagram?',
            },
            rawEvent: { author: 'story_agent' },
          },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Publish offer')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.getByText(/Post this on Instagram\?/i)).toBeVisible()
    await page.getByRole('button', { name: /^Yes$/i }).click()
    await expect(page.getByText(/Approved|Answered/i)).toBeVisible()
  })

  test('should handle message input validation and sending shortcuts', async ({ page }) => {
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.goto('/chat?agent=story_agent')

    const composer = page.getByPlaceholder('Ask anything...')
    const sendButton = page.getByRole('button', { name: 'Send message' })

    await expect(sendButton).toBeDisabled()
    await composer.fill('   ')
    await expect(sendButton).toBeDisabled()

    await composer.fill('Hello assistant')
    await expect(sendButton).toBeEnabled()
    await composer.press('Enter')
    await expect(page.getByTestId('message-list').getByText('Hello assistant')).toBeVisible()
  })

  test('should be responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.goto('/chat?agent=story_agent')

    await expect(page.getByRole('heading', { name: 'Chat with Story' })).toBeVisible()
    await expect(page.getByPlaceholder('Ask anything...')).toBeVisible()

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )
    expect(noOverflow).toBe(true)
  })

  test('should handle empty chat state with warm greeting and starter prompts', async ({
    page,
  }) => {
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.goto('/chat?agent=story_agent')

    await expect(page.getByText(/Good (morning|afternoon|evening), Megh/i)).toBeVisible()
    const starterBtn = page.locator('[data-testid="starter-prompt"], button').filter({
      hasText: /Write|Create|Help|Plan|Draft/i,
    }).first()
    await expect(starterBtn).toBeVisible()
  })

  test('should handle error states and failed session gracefully', async ({ page }) => {
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.route('**/v1/catalog/Agent/*', async (route) => {
      if (route.request().method().toUpperCase() === 'OPTIONS') {
        await route.fallback()
        return
      }
      await fulfillJson(route, 404, { code: '404', message: 'Not found' })
    })

    await page.goto('/chat?agent=missing_agent')
    await expect(page.getByRole('button', { name: /back to home/i })).toBeVisible()
  })

  test('should maintain scroll position with multi-message conversation', async ({ page }) => {
    const conv: MockConversationRecord = {
      id: 'conv-scroll-1',
      name: 'Long chat',
      agentId: 'story_agent',
      createdTime: '2026-12-24T09:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      conversations: [conv],
      onStream: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-sc1', threadId: conv.id, rawEvent: { author: 'story_agent' } },
          { type: 'TEXT_MESSAGE_START', messageId: 'u-sc1', role: 'user', runId: 'run-sc1' },
          { type: 'TEXT_MESSAGE_END', messageId: 'u-sc1', content: 'Message 1', runId: 'run-sc1' },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-20000001-cccc1111-1',
            role: 'assistant',
            runId: 'run-sc1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-20000001-cccc1111-1',
            delta: 'Reply 1 cleanly rendered',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-20000001-cccc1111-1',
            rawEvent: { author: 'story_agent' },
          },
          { type: 'RUN_FINISHED', runId: 'run-sc1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto(`/chat?session=${conv.id}`)
    await expect(page.getByText('Reply 1 cleanly rendered')).toBeVisible()
  })

  test('should handle network interruption gracefully', async ({ page }) => {
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.route('**/v1/agent/*/invoke', async (route) => {
      if (route.request().method().toUpperCase() === 'OPTIONS') {
        await route.fallback()
        return
      }
      await route.abort('failed')
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Test network interruption')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.getByTestId('user-message-failed')).toBeVisible({ timeout: 20000 })
    await expect(page.getByTestId('user-message-failed').getByText('Not sent')).toBeVisible()
    await expect(page.getByTestId('user-message-failed').getByRole('button', { name: 'Retry' })).toBeVisible()
    await expect(page.getByTestId('failed-reply-card')).toHaveCount(0)
  })

  test('should validate accessibility during chat interaction', async ({ page }) => {
    await setupMockBackend(page, { agents: CHAT_AGENTS })
    await page.goto('/chat?agent=story_agent')

    const composer = page.getByPlaceholder('Ask anything...')
    await expect(composer).toHaveAttribute('aria-label')
    await expect(page.getByRole('button', { name: 'Send message' })).toHaveAttribute(
      'aria-label',
      'Send message'
    )
  })

  test('should persist and display messages when reopening a session', async ({ page }) => {
    const conv: MockConversationRecord = {
      id: 'conv-reopen-1',
      name: 'Saved story chat',
      agentId: 'story_agent',
      createdTime: '2026-12-24T09:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      conversations: [conv],
      onStream: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-r1', threadId: conv.id, rawEvent: { author: 'story_agent' } },
          { type: 'TEXT_MESSAGE_START', messageId: 'u-r1', role: 'user', runId: 'run-r1' },
          { type: 'TEXT_MESSAGE_END', messageId: 'u-r1', content: 'Saved prompt', runId: 'run-r1' },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-30000001-dddd1111-1',
            role: 'assistant',
            runId: 'run-r1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-30000001-dddd1111-1',
            delta: 'Saved answer from history',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-30000001-dddd1111-1',
            rawEvent: { author: 'story_agent' },
          },
          { type: 'RUN_FINISHED', runId: 'run-r1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto(`/chat?session=${conv.id}`)
    await expect(page.getByText('Saved prompt')).toBeVisible()
    await expect(page.getByText('Saved answer from history')).toBeVisible()
  })

  test('should start a new chat with same agent from sidebar New Chat button', async ({
    page,
  }) => {
    const conv: MockConversationRecord = {
      id: 'conv-newchat-1',
      name: 'Old chat',
      agentId: 'story_agent',
      createdTime: '2026-12-24T09:00:00Z',
      updatedTime: '2026-12-24T10:00:00Z',
    }
    await setupMockBackend(page, {
      agents: CHAT_AGENTS,
      conversations: [conv],
      onStream: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-nc1', threadId: conv.id, rawEvent: { author: 'story_agent' } },
          { type: 'TEXT_MESSAGE_START', messageId: 'u-nc1', role: 'user', runId: 'run-nc1' },
          { type: 'TEXT_MESSAGE_END', messageId: 'u-nc1', content: 'Previous turn', runId: 'run-nc1' },
          { type: 'RUN_FINISHED', runId: 'run-nc1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto(`/chat?session=${conv.id}`)
    await expect(page.getByText('Previous turn')).toBeVisible()

    const openSidebarBtn = page.getByRole('button', { name: /open sidebar/i })
    if (await openSidebarBtn.isVisible({ timeout: 1000 })) {
      await openSidebarBtn.click()
    }
    await page.getByRole('button', { name: 'New Chat', exact: true }).click()
    await expect(page).toHaveURL(/\/chat\?agent=story_agent/)
  })
})
