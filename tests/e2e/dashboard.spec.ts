/**
 * Home / Dashboard Page E2E Tests
 *
 * Tests the shop-owner Home page including greeting, summary / get-started card,
 * responsive assistant cards, and navigation to chat.
 */

import { test, expect } from '@playwright/test'
import { setupMockBackend, fulfillJson } from './helpers/mockBackend'

test.describe('Dashboard Page', () => {
  test('should display dashboard with all sections', async ({ page }) => {
    await setupMockBackend(page, {
      conversations: [
        {
          id: 'conv-d1',
          name: 'Instagram festive post',
          agentId: 'social',
          createdTime: '2026-12-24T09:00:00Z',
          updatedTime: '2026-12-24T10:00:00Z',
        },
      ],
    })
    await page.goto('/dashboard')

    await expect(page).toHaveTitle(/Home - Agent Console/)
    await expect(page.getByRole('heading', { name: /here's your day/i })).toBeVisible()
    await expect(page.getByText(/Good (morning|afternoon|evening), Megh/i)).toBeVisible()
    await expect(page.getByTestId('assistants-grid')).toBeVisible()
    await expect(page.getByTestId('agent-card').first()).toBeVisible()
  })

  test('should show Get started card when there are no sessions yet', async ({ page }) => {
    await setupMockBackend(page, { conversations: [] })
    await page.goto('/dashboard')

    const getStarted = page.getByTestId('get-started-card')
    await expect(getStarted).toBeVisible()
    await expect(getStarted.getByText('Connect an app')).toBeVisible()
    await expect(getStarted.getByText('Have your first chat')).toBeVisible()
    await expect(getStarted.getByText('See what your assistant remembers')).toBeVisible()
  })

  test('should display assistant cards and navigate to chat when clicked', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const firstCard = page.getByTestId('agent-card').first()
    await expect(firstCard).toBeVisible()
    await expect(firstCard.getByRole('heading', { name: 'Social Media Manager' })).toBeVisible()

    const chatBtn = firstCard.getByRole('button', { name: /chat with/i })
    await expect(chatBtn).toBeVisible()
    await chatBtn.click()
    await expect(page).toHaveURL(/\/chat\?agent=social/)
  })

  test('should display today summary cards when conversations exist', async ({ page }) => {
    await setupMockBackend(page, {
      conversations: [
        {
          id: 'conv-d1',
          name: 'Instagram festive post',
          agentId: 'social',
          createdTime: '2026-12-24T09:00:00Z',
          updatedTime: '2026-12-24T10:00:00Z',
        },
      ],
    })
    await page.goto('/dashboard')

    await expect(page.getByText('Chats handled')).toBeVisible()
    await expect(page.getByText('Tasks done')).toBeVisible()
    await expect(page.getByText('Approvals waiting')).toBeVisible()
  })

  test('should handle loading and error states gracefully', async ({ page }) => {
    await setupMockBackend(page)
    await page.route('**/v1/catalog/list', async (route) => {
      if (route.request().method().toUpperCase() === 'OPTIONS') {
        await route.fallback()
        return
      }
      await fulfillJson(route, 403, { code: '403', message: 'Forbidden' })
    })

    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: /here's your day/i })).toBeVisible()
  })

  test('should be responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setupMockBackend(page)
    await page.goto('/dashboard')

    await expect(page.getByRole('heading', { name: /here's your day/i })).toBeVisible()
    await expect(page.getByTestId('agent-card').first()).toBeVisible()

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )
    expect(noHorizontalOverflow).toBe(true)
  })

  test('should handle empty agents state', async ({ page }) => {
    await setupMockBackend(page, { agents: [], conversations: [] })
    await page.goto('/dashboard')

    await expect(page.getByRole('heading', { name: /set up your first assistant/i })).toBeVisible()
  })
})
