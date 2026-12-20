import { describe, it, expect } from 'vitest'
import { getAgentColor, getAgentColorClasses } from '../agentColor'

describe('agentColor helper (B2)', () => {
  it('returns the exact same calm colour classes for the same agent name/id', () => {
    const first = getAgentColorClasses('Social Media Manager')
    const second = getAgentColorClasses('Social Media Manager')

    expect(first).toEqual(second)
    expect(getAgentColor('Social Media Manager')).toBe(first.pillClass)
    expect(first.avatarClass).toContain('bg-')
    expect(first.pillClass).toContain('border')
  })

  it('never assigns red, yellow, or orange hues', () => {
    const sampleNames = [
      'Social Media Manager',
      'Story Agent',
      'Web Research',
      'Inbox Helper',
      'Calendar Desk',
      'Unknown Agent',
      '',
    ]

    for (const name of sampleNames) {
      const palette = getAgentColorClasses(name)
      expect(['blue', 'teal', 'violet', 'indigo', 'emerald', 'sky', 'fuchsia', 'slate']).toContain(
        palette.hue
      )
      expect(palette.pillClass).not.toMatch(/\b(red|yellow|orange)-/)
      expect(palette.avatarClass).not.toMatch(/\b(red|yellow|orange)-/)
    }
  })
})
