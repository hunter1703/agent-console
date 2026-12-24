/**
 * Agent Management E2E Tests
 *
 * Verified against the mocked Agent Engine backend contract.
 */

import { test, expect } from '@playwright/test'
import { setupMockBackend, fulfillJson, type MockAgentRecord } from './helpers/mockBackend'

const SAMPLE_AGENTS: MockAgentRecord[] = [
  {
    id: 'social',
    name: 'Social Media Manager',
    description: 'Plans posts and festive campaigns for your shop.',
    createdTime: '2026-12-20T09:00:00Z',
    updatedTime: '2026-12-24T09:00:00Z',
  },
  {
    id: 'calendar_helper',
    name: 'Calendar Helper',
    description: 'Schedules meetings and reminders cleanly.',
    createdTime: '2026-12-20T09:00:00Z',
    updatedTime: '2026-12-23T09:00:00Z',
  },
]

test.describe('Agent Management', () => {
  test('should display agents page with all components', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    await expect(page).toHaveTitle(/Agents/, { timeout: 20000 })
    await expect(page.getByRole('heading', { name: /^Agents$/i })).toBeVisible()
    await expect(page.getByPlaceholder(/search agents/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /create new agent/i })).toBeVisible()
  })

  test('should display agent table with agent rows', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    const rows = page.locator('tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(page.getByText('Social Media Manager')).toBeVisible()
    await expect(page.getByText('Calendar Helper')).toBeVisible()
  })

  test('should search agents by name', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    await expect(page.locator('tbody tr')).toHaveCount(2)

    const searchInput = page.getByPlaceholder(/search agents/i)
    await searchInput.fill('Calendar')
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await expect(page.getByText('Calendar Helper')).toBeVisible()

    await searchInput.clear()
    await expect(page.locator('tbody tr')).toHaveCount(2)
  })

  test('should navigate to edit when clicking on agent row', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    await page.getByText('Social Media Manager').click()
    await expect(page).toHaveURL(/\/agents\/social\/edit/)
  })

  test('should show agent row actions on hover', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    const firstRow = page.locator('tbody tr').first()
    await firstRow.hover()

    await expect(firstRow.getByRole('button', { name: 'Edit agent' })).toBeVisible()
    await expect(firstRow.getByRole('button', { name: 'Schedule agent' })).toBeVisible()
    await expect(firstRow.getByRole('button', { name: 'Delete agent' })).toBeVisible()
  })

  test('should navigate to create page when clicking Create New Agent', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    await page.getByRole('button', { name: /create new agent/i }).click()
    await expect(page).toHaveURL(/\/agents\/new/)
  })

  test('should handle agent deletion with confirmation', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    const firstRow = page.locator('tbody tr').first()
    await firstRow.hover()
    await firstRow.getByRole('button', { name: 'Delete agent' }).click()

    const confirmDialog = page.locator('[role="dialog"]')
    await expect(confirmDialog).toBeVisible()
    await expect(confirmDialog.getByRole('heading', { name: /delete agent/i })).toBeVisible()

    const cancelButton = confirmDialog.getByRole('button', { name: /cancel/i })
    await expect(cancelButton).toBeVisible()
    await expect(confirmDialog.getByRole('button', { name: /^delete$/i })).toBeVisible()

    await cancelButton.click()
    await expect(confirmDialog).not.toBeVisible()
  })

  test('should be responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    await expect(page.getByRole('heading', { name: /^Agents$/i })).toBeVisible()
    await expect(page.getByPlaceholder(/search agents/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /create new agent/i })).toBeVisible()
  })

  test('should handle empty state when no agents exist', async ({ page }) => {
    await setupMockBackend(page, { agents: [] })
    await page.goto('/agents')

    await expect(page.getByRole('heading', { name: /build your first agent/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /create agent/i })).toBeVisible()
  })

  test('should handle error states gracefully', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.route('**/v1/catalog/list', async (route) => {
      if (route.request().method().toUpperCase() === 'OPTIONS') {
        await route.fallback()
        return
      }
      const body = route.request().postDataJSON() as { assetType?: string } | null
      if (body?.assetType === 'Agent') {
        await fulfillJson(route, 403, { code: '403', message: 'Forbidden' })
        return
      }
      await route.fallback()
    })

    await page.goto('/agents')
    await expect(page.getByText(/please sign in again|something went wrong/i)).toBeVisible({
      timeout: 15000,
    })
  })

  test('should display agent metadata columns', async ({ page }) => {
    await setupMockBackend(page, { agents: SAMPLE_AGENTS })
    await page.goto('/agents')

    const firstRow = page.locator('tbody tr').first()
    await expect(firstRow).toContainText('Social Media Manager')
    await expect(firstRow).toContainText('Plans posts and festive campaigns for your shop.')
  })
})
