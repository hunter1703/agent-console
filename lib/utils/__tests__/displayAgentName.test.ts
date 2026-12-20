import { describe, it, expect } from 'vitest'
import {
  displayAgentName,
  getAgentInitials,
  getUniqueAgentInitials,
} from '../displayAgentName'

describe('displayAgentName (C1)', () => {
  it('strips trailing Agent suffix case-insensitively while preserving normal words', () => {
    expect(displayAgentName('Social Media Manager Agent')).toBe('Social Media Manager')
    expect(displayAgentName('Story Agent')).toBe('Story')
    expect(displayAgentName('Web Research agent')).toBe('Web Research')
    expect(displayAgentName('Support Desk')).toBe('Support Desk')
    expect(displayAgentName('Agent')).toBe('Agent')
    expect(displayAgentName('')).toBe('Assistant')
  })

  it('produces distinct initials for Social Media Manager Agent and Story Agent', () => {
    const initials = getUniqueAgentInitials([
      { id: 'social', name: 'Social Media Manager Agent' },
      { id: 'story', name: 'Story Agent' },
      { id: 'research', name: 'Web Research Agent' },
    ])

    expect(initials.social).toBe('SM')
    expect(initials.story).toBe('ST')
    expect(initials.research).toBe('WR')
    expect(new Set(Object.values(initials)).size).toBe(3)
  })

  it('disambiguates colliding visible agents using second-word letters before numeric fallback', () => {
    const initials = getUniqueAgentInitials([
      { id: 'a1', name: 'Social Media Manager Agent' },
      { id: 'a2', name: 'Sales Mentor Agent' },
    ])

    expect(initials.a1).toBe('SM')
    expect(initials.a2).toBe('ME')
    expect(initials.a1).not.toBe(initials.a2)
  })

  it('returns sensible two-letter defaults from getAgentInitials', () => {
    expect(getAgentInitials('Story Agent')).toBe('ST')
    expect(getAgentInitials('Social Media Manager Agent')).toBe('SM')
  })
})
