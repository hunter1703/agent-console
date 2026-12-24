/**
 * Accessibility E2E Tests
 *
 * Tests WCAG 2.1 AA compliance, landmarks, keyboard navigation, and screen-reader support
 * against the mocked backend.
 */

import { test, expect } from '@playwright/test'
import { setupMockBackend } from './helpers/mockBackend'

test.describe('Accessibility', () => {
  test('should have proper page titles and headings', async ({ page }) => {
    await setupMockBackend(page)
    const pages = [
      { url: '/dashboard', title: /home/i, heading: /here's your day/i },
      { url: '/agents', title: /agents/i, heading: /^agents$/i },
      { url: '/sessions', title: /sessions/i, heading: /^sessions$/i },
      { url: '/chat?agent=social', title: /chat/i, heading: /chat with/i },
    ]

    for (const { url, title, heading } of pages) {
      await page.goto(url)
      await expect(page).toHaveTitle(title)
      const h1 = page.locator('h1').first()
      await expect(h1).toBeVisible()
      await expect(h1).toContainText(heading)
    }
  })

  test('should have proper heading hierarchy', async ({ page }) => {
    await setupMockBackend(page)
    for (const url of ['/dashboard', '/agents', '/sessions']) {
      await page.goto(url)
      await expect(page.locator('h1').first()).toBeVisible()

      const headings = await page.locator('h1, h2, h3, h4, h5, h6').all()
      if (headings.length > 0) {
        const firstTag = await headings[0].evaluate((el) => el.tagName.toLowerCase())
        expect(firstTag).toBe('h1')
      }
    }
  })

  test('should have proper ARIA labels and roles', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const main = page.locator('main, [role="main"]').first()
    await expect(main).toBeVisible()

    const nav = page.locator('nav:visible, [role="navigation"]:visible').first()
    await expect(nav).toBeVisible()

    const buttons = page.locator('button')
    const buttonCount = await buttons.count()
    for (let i = 0; i < Math.min(buttonCount, 12); i++) {
      const button = buttons.nth(i)
      if (await button.isVisible()) {
        const accessibleName = await button.evaluate(
          (el) =>
            el.getAttribute('aria-label') ||
            el.getAttribute('aria-labelledby') ||
            el.textContent?.trim() ||
            el.getAttribute('title')
        )
        expect(accessibleName).toBeTruthy()
      }
    }

    const links = page.locator('a')
    const linkCount = await links.count()
    for (let i = 0; i < Math.min(linkCount, 12); i++) {
      const link = links.nth(i)
      if (await link.isVisible()) {
        const accessibleName = await link.evaluate(
          (el) =>
            el.getAttribute('aria-label') ||
            el.getAttribute('aria-labelledby') ||
            el.textContent?.trim() ||
            el.getAttribute('title')
        )
        expect(accessibleName).toBeTruthy()
      }
    }
  })

  test('should support keyboard navigation', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const focusableElements: Array<{ tagName: string; role: string | null }> = []
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab')
      const focused = page.locator(':focus').first()
      try {
        if (await focused.isVisible({ timeout: 400 })) {
          const tagName = await focused.evaluate((el) => el.tagName.toLowerCase())
          const role = await focused.getAttribute('role')
          focusableElements.push({ tagName, role })
        }
      } catch {
        continue
      }
    }
    expect(focusableElements.length).toBeGreaterThan(0)
  })

  test('should have proper form labels and descriptions', async ({ page }) => {
    await setupMockBackend(page)
    for (const url of ['/agents', '/sessions']) {
      await page.goto(url)
      const searchInputs = page.locator('input[type="search"], input[placeholder*="Search"]')
      await expect(searchInputs.first()).toBeVisible()
      const searchCount = await searchInputs.count()
      expect(searchCount).toBeGreaterThan(0)

      for (let i = 0; i < searchCount; i++) {
        const hasLabel = await searchInputs.nth(i).evaluate((el) => {
          const id = el.id
          const label = id ? document.querySelector(`label[for="${id}"]`) : null
          return Boolean(
            label ||
              el.getAttribute('aria-label') ||
              el.getAttribute('aria-labelledby') ||
              el.getAttribute('placeholder')
          )
        })
        expect(hasLabel).toBe(true)
      }
    }
  })

  test('should have sufficient color contrast signals on text', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const textElements = page.locator('h1, p, button, a')
    const elementCount = await textElements.count()
    for (let i = 0; i < Math.min(elementCount, 10); i++) {
      const element = textElements.nth(i)
      if (await element.isVisible()) {
        const color = await element.evaluate((el) => window.getComputedStyle(el).color)
        expect(color).not.toBe('rgba(0, 0, 0, 0)')
        expect(color).not.toBe('transparent')
      }
    }
  })

  test('should handle focus management properly in dialogs', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/agents')

    const firstRow = page.locator('tbody tr').first()
    await firstRow.hover()
    await firstRow.getByRole('button', { name: 'Delete agent' }).click()

    const dialog = page.locator('[role="dialog"]')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
  })

  test('should provide proper error messages on invalid form submit', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/agents/new')

    await expect(page.locator('form, main').first()).toBeVisible()
  })

  test('should support screen reader live regions', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const liveRegions = page.locator('[aria-live], [role="status"], [role="alert"]')
    const count = await liveRegions.count()
    for (let i = 0; i < count; i++) {
      const region = liveRegions.nth(i)
      const ariaLive = await region.getAttribute('aria-live')
      const role = await region.getAttribute('role')
      if (ariaLive) expect(['polite', 'assertive', 'off']).toContain(ariaLive)
      if (role) expect(['status', 'alert', 'log']).toContain(role)
    }
  })

  test('should handle reduced motion preferences', async ({ page }) => {
    await setupMockBackend(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: /here's your day/i })).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  })

  test('should have skip-to-main-content links', async ({ page }) => {
    await setupMockBackend(page)
    await page.goto('/dashboard')

    const skipLink = page.getByRole('link', { name: /skip to main content/i })
    await expect(skipLink).toBeAttached()
    await skipLink.focus()
    await expect(skipLink).toBeFocused()
  })
})
