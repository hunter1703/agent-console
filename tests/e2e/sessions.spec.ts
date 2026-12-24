/**
 * Session Browser E2E Tests
 *
 * Verified against the mocked Agent Engine backend contract
 * (POST /v1/catalog/list Conversation, GET /v1/auth/me, DELETE /v1/conversation/{id}).
 */

import { test, expect } from '@playwright/test'
import { setupMockBackend, fulfillJson, type MockConversationRecord } from './helpers/mockBackend'

const SAMPLE_CONVERSATIONS: MockConversationRecord[] = [
  {
    id: 'conv-s1',
    name: 'Untitled Conversation',
    agentId: 'social',
    createdTime: '2026-12-24T10:00:00Z',
    updatedTime: '2026-12-24T10:15:00Z',
  },
  {
    id: 'conv-s2',
    name: 'Weekend Flash Sale Copy',
    agentId: 'social',
    createdTime: '2026-12-24T09:00:00Z',
    updatedTime: '2026-12-24T09:45:00Z',
  },
]

test.describe('Session Browser', () => {
  test('should display sessions page with all components', async ({ page }) => {
    await setupMockBackend(page, { conversations: SAMPLE_CONVERSATIONS })
    await page.goto('/sessions')

    await expect(page).toHaveTitle(/Sessions/, { timeout: 20000 })
    await expect(page.getByRole('heading', { name: /sessions/i })).toBeVisible()
    await expect(page.getByPlaceholder(/search sessions/i)).toBeVisible()
    await expect(page.locator('select')).toBeVisible()
  })

  test('should display conversation list and map Untitled Conversation to New chat', async ({
    page,
  }) => {
    await setupMockBackend(page, { conversations: SAMPLE_CONVERSATIONS })
    await page.goto('/sessions')

    const rows = page.locator('tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(page.getByText('New chat')).toBeVisible()
    await expect(page.getByText('Weekend Flash Sale Copy')).toBeVisible()
  })

  test('should search sessions by name', async ({ page }) => {
    await setupMockBackend(page, { conversations: SAMPLE_CONVERSATIONS })
    await page.goto('/sessions')

    await expect(page.locator('tbody tr')).toHaveCount(2)

    const searchInput = page.getByPlaceholder(/search sessions/i)
    await searchInput.fill('Weekend')
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await expect(page.getByText('Weekend Flash Sale Copy')).toBeVisible()

    await searchInput.clear()
    await expect(page.locator('tbody tr')).toHaveCount(2)
  })

  test('should navigate to chat when clicking on session', async ({ page }) => {
    await setupMockBackend(page, { conversations: SAMPLE_CONVERSATIONS })
    await page.goto('/sessions')

    await page.getByText('Weekend Flash Sale Copy').click()
    await expect(page).toHaveURL(/\/chat\?session=conv-s2/)
    await expect(page.locator('h1').first()).toBeVisible()
  })

  test('should be responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setupMockBackend(page, { conversations: SAMPLE_CONVERSATIONS })
    await page.goto('/sessions')

    await expect(page.getByRole('heading', { name: /sessions/i })).toBeVisible()
    await expect(page.getByPlaceholder(/search sessions/i)).toBeVisible()
    await expect(page.getByText('Weekend Flash Sale Copy')).toBeVisible()
  })

  test('should handle empty state when no conversations exist', async ({ page }) => {
    await setupMockBackend(page, { conversations: [] })
    await page.goto('/sessions')

    await expect(page.getByText('No conversations yet')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start a new chat' })).toBeVisible()
  })

  test('should handle error states gracefully', async ({ page }) => {
    await setupMockBackend(page, { conversations: SAMPLE_CONVERSATIONS })
    await page.route('**/v1/catalog/list', async (route) => {
      if (route.request().method().toUpperCase() === 'OPTIONS') {
        await route.fallback()
        return
      }
      const body = route.request().postDataJSON() as { assetType?: string } | null
      if (body?.assetType === 'Conversation' || body?.assetType === 'AgentSession') {
        await fulfillJson(route, 403, { code: '403', message: 'Forbidden' })
        return
      }
      await route.fallback()
    })

    await page.goto('/sessions')
    const errorState = page.locator('[data-testid="error-state"]')
    await expect(errorState).toBeVisible({ timeout: 15000 })
  })
})
