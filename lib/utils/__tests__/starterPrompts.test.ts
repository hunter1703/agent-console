import { describe, it, expect } from 'vitest'
import { getAgentStarterPrompts, getTimeOfDayGreeting, resolveUserName } from '../starterPrompts'
import type { Agent } from '@/lib/api/types'

const baseAgent: Agent = {
  id: 'agent-1',
  agentId: 'agent-1',
  name: 'Helper',
  createdTime: '2026-01-01T00:00:00Z',
  updatedTime: '2026-01-01T00:00:00Z',
}

describe('getTimeOfDayGreeting', () => {
  it('formats morning, afternoon, and evening greetings with first name', () => {
    expect(getTimeOfDayGreeting('Megh Thakkar', new Date(2026, 0, 1, 9, 0))).toBe(
      'Good morning, Megh'
    )
    expect(getTimeOfDayGreeting('Megh Thakkar', new Date(2026, 0, 1, 14, 0))).toBe(
      'Good afternoon, Megh'
    )
    expect(getTimeOfDayGreeting('Megh Thakkar', new Date(2026, 0, 1, 20, 0))).toBe(
      'Good evening, Megh'
    )
  })

  it('extracts and capitalizes first name from lowercase usernames and emails', () => {
    expect(getTimeOfDayGreeting('megh.thakkar@example.com', new Date(2026, 0, 1, 20, 0))).toBe(
      'Good evening, Megh'
    )
    expect(resolveUserName({ id: '1', displayName: '   ', username: 'megh' })).toBe('megh')
    expect(resolveUserName({ id: '1', displayName: '', email: 'megh@example.com' })).toBe(
      'megh@example.com'
    )
  })

  it('omits name gracefully when user name is unavailable', () => {
    expect(getTimeOfDayGreeting(null, new Date(2026, 0, 1, 20, 0))).toBe('Good evening')
  })
})

describe('getAgentStarterPrompts', () => {
  it('prefers backend-provided starter prompts when present', () => {
    const agent = {
      ...baseAgent,
      name: 'Social Manager',
      metadata: {
        starterPrompts: [
          'Draft my Instagram reel caption',
          'Plan posts for Diwali week',
          'Summarize comments from today',
        ],
      },
    } as Agent

    const prompts = getAgentStarterPrompts(agent)
    expect(prompts).toHaveLength(3)
    expect(prompts.map(p => p.text)).toEqual([
      'Draft my Instagram reel caption',
      'Plan posts for Diwali week',
      'Summarize comments from today',
    ])
  })

  it('tailors 3 prompts to non-coding agents and never shows "Write some code"', () => {
    const marketingAgent: Agent = {
      ...baseAgent,
      name: 'Instagram Growth Partner',
      description: 'Writes social media captions and weekly content plans for small shops.',
    }

    const prompts = getAgentStarterPrompts(marketingAgent)
    expect(prompts).toHaveLength(3)
    for (const p of prompts) {
      expect(p.text.toLowerCase()).not.toContain('code')
      expect(p.prompt.toLowerCase()).not.toContain('code')
    }
  })

  it('uses description-tailored prompts for general agents without coding prompts', () => {
    const bakerAgent: Agent = {
      ...baseAgent,
      name: 'Bakery Desk',
      description: 'Helps manage daily cake orders and ingredient prep lists.',
    }

    const prompts = getAgentStarterPrompts(bakerAgent)
    expect(prompts).toHaveLength(3)
    expect(prompts[0].text).toContain('Helps manage daily cake orders')
    expect(prompts.every(p => !/write some code/i.test(p.text))).toBe(true)
  })
})
