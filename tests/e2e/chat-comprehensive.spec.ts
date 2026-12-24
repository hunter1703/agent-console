/**
 * Comprehensive Chat Interface E2E Tests
 *
 * Verified against the mocked Agent Engine backend contract for planning widgets,
 * spawn_agent / await_agent tools, web search, and text / decision interrupts.
 */

import { test, expect } from '@playwright/test'
import { fulfillSse, setupMockBackend, type MockAgentRecord } from './helpers/mockBackend'

const TEST_AGENTS: MockAgentRecord[] = [
  {
    id: 'story_agent',
    name: 'Story Agent',
    description: 'Writes a complete, polished short story from your prompt.',
    createdTime: '2026-12-20T09:00:00Z',
    updatedTime: '2026-12-24T09:00:00Z',
  },
  {
    id: 'web_research_agent',
    name: 'Web Research Agent',
    description: 'Web research assistant with citation standards.',
    createdTime: '2026-12-20T09:00:00Z',
    updatedTime: '2026-12-24T09:00:00Z',
  },
]

test.describe('Comprehensive Agent Interactions', () => {
  test('should display planning widgets when story_agent creates a plan', async ({ page }) => {
    await setupMockBackend(page, {
      agents: TEST_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-cp1', threadId: 'conv-cp1', rawEvent: { author: 'story_agent' } },
          {
            type: 'TOOL_CALL_START',
            toolCallId: 'tc-spawn-1',
            toolCallName: 'spawn_agent',
            runId: 'run-cp1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TOOL_CALL_END',
            toolCallId: 'tc-spawn-1',
            arguments: JSON.stringify({ agent_id: 'story_phase_1', goal: 'Draft outline' }),
          },
          {
            type: 'TOOL_CALL_RESULT',
            toolCallId: 'tc-spawn-1',
            messageId: 'tr-spawn-1',
            content: JSON.stringify({ child_session_id: 'child-1' }),
          },
          {
            type: 'TEXT_MESSAGE_START',
            messageId: 'msg-40000001-aaaa1111-1',
            role: 'assistant',
            runId: 'run-cp1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TEXT_MESSAGE_CHUNK',
            messageId: 'msg-40000001-aaaa1111-1',
            delta: 'A small robot learned to smile every morning when the bakery opened.',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TEXT_MESSAGE_END',
            messageId: 'msg-40000001-aaaa1111-1',
            rawEvent: { author: 'story_agent' },
          },
          { type: 'RUN_FINISHED', runId: 'run-cp1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Write a short story about a robot')
    await page.getByRole('button', { name: 'Send message' }).click()

    const progress = page.getByTestId('plain-progress-card').first()
    await expect(progress).toBeVisible()
    await progress.getByRole('button', { name: /show details/i }).click()
    await expect(page.getByTestId('tool-execution-card')).toBeVisible()
    await expect(
      page.getByText('A small robot learned to smile every morning when the bakery opened.')
    ).toBeVisible()
  })

  test('should display await_agent tool execution', async ({ page }) => {
    await setupMockBackend(page, {
      agents: TEST_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-aw1', threadId: 'conv-aw1', rawEvent: { author: 'story_agent' } },
          {
            type: 'TOOL_CALL_START',
            toolCallId: 'tc-await-1',
            toolCallName: 'await_agent',
            runId: 'run-aw1',
            rawEvent: { author: 'story_agent' },
          },
          {
            type: 'TOOL_CALL_END',
            toolCallId: 'tc-await-1',
            arguments: JSON.stringify({ session_id: 'child-1' }),
          },
          {
            type: 'TOOL_CALL_RESULT',
            toolCallId: 'tc-await-1',
            messageId: 'tr-await-1',
            content: JSON.stringify({ status: 'completed' }),
          },
          { type: 'RUN_FINISHED', runId: 'run-aw1', rawEvent: { author: 'story_agent' } },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Wait for helper')
    await page.getByRole('button', { name: 'Send message' }).click()

    const progress = page.getByTestId('plain-progress-card').first()
    await expect(progress).toBeVisible()
    await progress.getByRole('button', { name: /show details/i }).click()
    await expect(page.getByTestId('tool-execution-card')).toBeVisible()
  })

  test('should handle text confirmation requests', async ({ page }) => {
    await setupMockBackend(page, {
      agents: TEST_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-ti1', threadId: 'conv-ti1', rawEvent: { author: 'story_agent' } },
          {
            type: 'CUSTOM',
            name: 'interrupt_requested',
            value: {
              interruptId: 'int-text-1',
              question: 'What shop name should I print on the banner?',
              allowCustomAnswer: true,
            },
            rawEvent: { author: 'story_agent' },
          },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Design banner')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page).toHaveURL(/\/chat\?session=conv-ti1/)
    await page.waitForTimeout(450)
    await expect(
      page.getByText('What shop name should I print on the banner?')
    ).toBeVisible()
    const answerBox = page.getByPlaceholder('Type your answer here...')
    await answerBox.fill('Sharma Electronics')
    await expect(answerBox).toHaveValue('Sharma Electronics')
    const submitBtn = page.getByRole('button', { name: /^submit$/i })
    await expect(submitBtn).toBeEnabled()
    await submitBtn.click()
    await expect(page.getByText('Sharma Electronics')).toBeVisible()
  })

  test('should handle decision confirmation without options (Yes / Edit / No)', async ({
    page,
  }) => {
    await setupMockBackend(page, {
      agents: TEST_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-di1', threadId: 'conv-di1', rawEvent: { author: 'story_agent' } },
          {
            type: 'CUSTOM',
            name: 'interrupt_requested',
            value: {
              interruptId: 'int-dec-1',
              question: 'Send this SMS reminder to customers?',
            },
            rawEvent: { author: 'story_agent' },
          },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Send reminder')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page.getByText(/Send this message\?|Send this SMS reminder/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Yes$/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Edit$/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^No$/i })).toBeVisible()

    await page.getByRole('button', { name: /^Yes$/i }).click()
    await expect(page.getByText(/Approved/i)).toBeVisible()
  })

  test('should handle decision confirmation with options', async ({ page }) => {
    await setupMockBackend(page, {
      agents: TEST_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          { type: 'RUN_STARTED', runId: 'run-mc1', threadId: 'conv-mc1', rawEvent: { author: 'story_agent' } },
          {
            type: 'CUSTOM',
            name: 'interrupt_requested',
            value: {
              interruptId: 'int-mc-1',
              question: 'Which discount channel should we use?',
              options: ['WhatsApp Broadcast', 'Instagram Story'],
            },
            rawEvent: { author: 'story_agent' },
          },
        ])
      },
    })

    await page.goto('/chat?agent=story_agent')
    await page.getByPlaceholder('Ask anything...').fill('Pick promo channel')
    await page.getByRole('button', { name: 'Send message' }).click()

    await expect(page).toHaveURL(/\/chat\?session=conv-mc1/)
    await page.waitForTimeout(450)
    await expect(page.getByText('Which discount channel should we use?')).toBeVisible()
    await page.getByRole('button', { name: 'WhatsApp Broadcast' }).click()
    const submitBtn = page.getByRole('button', { name: /^submit$/i })
    await expect(submitBtn).toBeEnabled()
    await submitBtn.click()
    await expect(page.getByText('Thinking…')).toBeVisible()
    await expect(page.getByText('WhatsApp Broadcast')).toBeVisible()
  })

  test('should display web_research tool execution cleanly', async ({ page }) => {
    await setupMockBackend(page, {
      agents: TEST_AGENTS,
      onInvoke: async ({ route }) => {
        await fulfillSse(route, [
          {
            type: 'RUN_STARTED',
            runId: 'run-wr1',
            threadId: 'conv-wr1',
            rawEvent: { author: 'web_research_agent' },
          },
          {
            type: 'TOOL_CALL_START',
            toolCallId: 'tc-wr-1',
            toolCallName: 'brave_search',
            runId: 'run-wr1',
            rawEvent: { author: 'web_research_agent' },
          },
          {
            type: 'TOOL_CALL_END',
            toolCallId: 'tc-wr-1',
            arguments: JSON.stringify({ query: 'India festival retail dates 2026' }),
          },
          {
            type: 'TOOL_CALL_RESULT',
            toolCallId: 'tc-wr-1',
            messageId: 'tr-wr-1',
            content: JSON.stringify({
              results: [{ title: 'Retail Calendar 2026', url: 'https://example.com/calendar' }],
            }),
          },
          { type: 'RUN_FINISHED', runId: 'run-wr1', rawEvent: { author: 'web_research_agent' } },
        ])
      },
    })

    await page.goto('/chat?agent=web_research_agent')
    await page.getByPlaceholder('Ask anything...').fill('Research festival dates')
    await page.getByRole('button', { name: 'Send message' }).click()

    const progress = page.getByTestId('plain-progress-card').first()
    await expect(progress).toBeVisible()
    await expect(progress).toContainText(/searching the web|found/i)
    await progress.getByRole('button', { name: /show details/i }).click()
    await expect(progress.getByRole('button', { name: /hide details/i })).toBeVisible()
    await expect(page.getByText('Retail Calendar 2026')).toBeVisible()
  })
})
