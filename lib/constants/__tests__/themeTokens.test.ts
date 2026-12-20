import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { darkTheme } from '../theme'

describe('Warm dark palette and amber primary contrast (B1)', () => {
  it('sets warm dark palette and amber primary in app/globals.css and theme constants', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8')
    const darkBlockMatch = css.match(/\.dark\s*\{([\s\S]*?)\}/)
    expect(darkBlockMatch).not.toBeNull()
    const darkBlock = darkBlockMatch![1]

    expect(darkBlock).toContain('--color-background: #14110F;')
    expect(darkBlock).toContain('--color-surface: #1E1A17;')
    expect(darkBlock).toContain('--color-surface-hover: #2A2521;')
    expect(darkBlock).toContain('--color-surface-elevated: #25201C;')
    expect(darkBlock).toContain('--color-text-primary: #EEE8DF;')
    expect(darkBlock).toContain('--color-text-secondary: #CFC7BC;')
    expect(darkBlock).toContain('--color-text-tertiary: #A69D92;')
    expect(darkBlock).toContain('--color-text-inverse: #1C1917;')
    expect(darkBlock).toContain('--color-primary: #FBBF24;')

    expect(darkTheme.background).toBe('#14110F')
    expect(darkTheme.primary).toBe('#FBBF24')
    expect(darkTheme.text.inverse).toBe('#1C1917')
  })
})
