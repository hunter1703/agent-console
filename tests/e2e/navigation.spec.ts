/**
 * Navigation and Layout E2E Tests
 *
 * Verified against the mocked backend and responsive desktop / mobile navigation.
 */

import { test, expect } from '@playwright/test'
import { setupMockBackend } from './helpers/mockBackend'

test.describe('Navigation and Layout', () => {
  test('should navigate between all main pages', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: /here's your day/i })).toBeVisible()

    const viewport = page.viewportSize()
    const isMobile = (viewport?.width ?? 1280) < 768

    if (isMobile) {
      await page.getByRole('link', { name: 'Chats' }).click()
      await expect(page).toHaveURL('/sessions')
      await expect(page.getByRole('heading', { name: /sessions/i })).toBeVisible()

      await page.getByRole('button', { name: /more navigation and options|more/i }).click()
      await page.getByRole('link', { name: /agents/i }).click()
      await expect(page).toHaveURL('/agents')
      await expect(page.getByRole('heading', { name: /^Agents$/i })).toBeVisible()

      const homeLink = page.getByRole('link', { name: 'Home' })
      await homeLink.focus()
      await homeLink.press('Enter')
      await expect(page).toHaveURL('/dashboard')
    } else {
      await page.getByRole('link', { name: 'Agents' }).click()
      await expect(page).toHaveURL('/agents')
      await expect(page.getByRole('heading', { name: /^Agents$/i })).toBeVisible()

      await page.getByRole('link', { name: 'Sessions' }).click()
      await expect(page).toHaveURL('/sessions')
      await expect(page.getByRole('heading', { name: /sessions/i })).toBeVisible()

      const homeLink = page.getByRole('link', { name: 'Home' })
      await homeLink.focus()
      await homeLink.press('Enter')
      await expect(page).toHaveURL('/dashboard')
    }
  })

  test('should display consistent header across top-level pages', async ({ page }) => {
    await setupMockBackend(page)
    const viewport = page.viewportSize()
    const isMobile = (viewport?.width ?? 1280) < 768

    for (const pagePath of ['/dashboard', '/agents', '/sessions']) {
      await page.goto(pagePath)
      const nav = page.getByRole('navigation', {
        name: isMobile ? 'Mobile navigation' : 'Main navigation',
      })
      await expect(nav).toBeVisible()
      await expect(nav.locator('a').first()).toBeVisible()
    }
  })

  test('should show active navigation state', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const homeLink = page.getByRole('link', { name: 'Home' }).first()
    await expect(homeLink).toHaveAttribute('aria-current', 'page')

    const viewport = page.viewportSize()
    const isMobile = (viewport?.width ?? 1280) < 768
    if (!isMobile) {
      await page.goto('/agents')
      const agentsLink = page.getByRole('link', { name: 'Agents' }).first()
      await expect(agentsLink).toHaveAttribute('aria-current', 'page')
    }
  })

  test('should display chat header with back-to-home navigation', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/chat?agent=social')

    await expect(page.getByRole('heading', { name: /chat with/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /home/i })).toBeVisible()
  })

  test('should handle browser back/forward navigation', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')
    await expect(page).toHaveURL('/dashboard')

    const viewport = page.viewportSize()
    const isMobile = (viewport?.width ?? 1280) < 768

    if (isMobile) {
      await page.getByRole('link', { name: 'Approvals' }).click()
      await expect(page).toHaveURL('/approvals')

      await page.getByRole('link', { name: 'Chats' }).click()
      await expect(page).toHaveURL('/sessions')

      await page.goBack()
      await expect(page).toHaveURL('/approvals')

      await page.goForward()
      await expect(page).toHaveURL('/sessions')
    } else {
      await page.getByRole('link', { name: 'Agents' }).click()
      await expect(page).toHaveURL('/agents')

      await page.getByRole('link', { name: 'Sessions' }).click()
      await expect(page).toHaveURL('/sessions')

      await page.goBack()
      await expect(page).toHaveURL('/agents')

      await page.goForward()
      await expect(page).toHaveURL('/sessions')
    }
  })

  test('should handle deep linking correctly', async ({ page }) => {
    await setupMockBackend(page)
    const testUrls = [
      { url: '/agents', heading: /^Agents$/i },
      { url: '/sessions', heading: /^Sessions$/i },
      { url: '/chat?agent=social', heading: /chat with/i },
    ]

    for (const { url, heading } of testUrls) {
      await page.goto(url)
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    }
  })

  test('should handle 404 pages gracefully', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/non-existent-page')

    await expect(page.getByText(/404|not found/i).first()).toBeVisible({ timeout: 15000 })
  })

  test('should maintain responsive layout across pages', async ({ page }) => {
    await setupMockBackend(page)
    const pages = ['/dashboard', '/agents', '/sessions']

    await page.setViewportSize({ width: 1280, height: 800 })
    for (const pagePath of pages) {
      await page.goto(pagePath)
      await expect(page.locator('main, [role="main"]').first()).toBeVisible()
    }

    await page.setViewportSize({ width: 390, height: 844 })
    for (const pagePath of pages) {
      await page.goto(pagePath)
      await expect(page.locator('main, [role="main"]').first()).toBeVisible()
    }
  })

  test('should handle theme switching consistently', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const viewport = page.viewportSize()
    const isMobile = (viewport?.width ?? 1280) < 768
    if (isMobile) {
      await page.getByRole('button', { name: /more/i }).click()
    }

    const themeToggle = page.getByRole('button', { name: /theme|dark mode|light mode|toggle/i }).first()
    await expect(themeToggle).toBeVisible()

    const initialTheme = await page.evaluate(() =>
      document.documentElement.classList.contains('dark')
    )
    await themeToggle.click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
      .not.toBe(initialTheme)
  })

  test('should handle keyboard navigation', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const skipLink = page.getByRole('link', { name: /skip to main content/i })
    await skipLink.focus()
    await expect(skipLink).toBeFocused()

    await page.keyboard.press('Tab')
    await expect(page.locator(':focus').first()).toBeAttached()
  })

  test('should handle page transitions smoothly', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const viewport = page.viewportSize()
    const isMobile = (viewport?.width ?? 1280) < 768
    if (isMobile) {
      await page.getByRole('link', { name: 'Chats' }).click()
      await expect(page.getByRole('heading', { name: /sessions/i })).toBeVisible()
    } else {
      await page.getByRole('link', { name: 'Agents' }).click()
      await expect(page.getByRole('heading', { name: /^Agents$/i })).toBeVisible()
    }
  })

  test('should handle external link attributes safely', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const externalLinks = page.locator('a[href^="http"][target="_blank"]')
    const count = await externalLinks.count()
    for (let i = 0; i < count; i++) {
      const rel = await externalLinks.nth(i).getAttribute('rel')
      expect(rel).toContain('noopener')
    }
  })
})
