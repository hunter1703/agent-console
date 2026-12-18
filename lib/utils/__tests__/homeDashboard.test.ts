import { describe, it, expect } from 'vitest'
import {
  computeTodaySummary,
  groupAgentsByJob,
  isInternalOrTestAgent,
  type HomeAgent,
  type HomeSession,
} from '../homeDashboard'

const makeAgent = (overrides: Partial<HomeAgent>): HomeAgent => ({
  id: 'agent-1',
  agentId: 'agent-1',
  name: 'Helper',
  createdTime: '2026-12-17T08:00:00Z',
  updatedTime: '2026-12-17T08:00:00Z',
  ...overrides,
})

describe('isInternalOrTestAgent and groupAgentsByJob', () => {
  it('hides test and internal agents for normal users, and shows them for admins', () => {
    const agents: HomeAgent[] = [
      makeAgent({ id: 'a1', name: 'Marketing Helper', description: 'Social posts and Instagram' }),
      makeAgent({ id: 'a2', name: 'Eval Test Agent', description: 'Internal QA fixture' }),
      makeAgent({
        id: 'a3',
        name: 'Inbox Helper',
        description: 'Gmail and calendar',
        metadata: { featured: true },
      }),
      makeAgent({
        id: 'a4',
        name: 'Sandbox Runner',
        metadata: { internal: true },
      }),
    ]

    expect(isInternalOrTestAgent(agents[1])).toBe(true)
    expect(isInternalOrTestAgent(agents[3])).toBe(true)
    expect(isInternalOrTestAgent(agents[0])).toBe(false)

    const userResult = groupAgentsByJob(agents, { includeInternal: false })
    expect(userResult.orderedAgents.map(a => a.id)).toEqual(['a3', 'a1'])
    expect(userResult.groups.map(g => g.label)).toEqual([
      'Inbox & Calendar',
      'Customer & Social',
    ])

    const adminResult = groupAgentsByJob(agents, { includeInternal: true })
    expect(adminResult.orderedAgents).toHaveLength(4)
  })

  it('hides classifiers and Story Phase 1-4 steps from normal users while keeping Story Agent visible', () => {
    const agents: HomeAgent[] = [
      makeAgent({ id: 'story-agent', name: 'Story Agent', description: 'Creates full stories end-to-end' }),
      makeAgent({ id: 'story-phase-1', name: 'Story Phase 1', description: 'Outline step' }),
      makeAgent({ id: 'story-phase-2', name: 'Story Phase 2', description: 'Drafting step' }),
      makeAgent({ id: 'story-phase-3', name: 'Story Phase 3', description: 'Revision step' }),
      makeAgent({ id: 'story-phase-4', name: 'Story Phase 4', description: 'Polish step' }),
      makeAgent({ id: 'intent-classifier', name: 'Intent Classifier', description: 'Routes incoming requests' }),
    ]

    expect(isInternalOrTestAgent(agents[0])).toBe(false)
    expect(isInternalOrTestAgent(agents[1])).toBe(true)
    expect(isInternalOrTestAgent(agents[2])).toBe(true)
    expect(isInternalOrTestAgent(agents[3])).toBe(true)
    expect(isInternalOrTestAgent(agents[4])).toBe(true)
    expect(isInternalOrTestAgent(agents[5])).toBe(true)

    const userResult = groupAgentsByJob(agents, { includeInternal: false })
    expect(userResult.orderedAgents.map(a => a.id)).toEqual(['story-agent'])

    const adminResult = groupAgentsByJob(agents, { includeInternal: true })
    expect(adminResult.orderedAgents).toHaveLength(6)
  })
})

describe('computeTodaySummary', () => {
  it('counts today chats, completed tasks, waiting approvals, and learned facts', () => {
    const now = new Date(2026, 11, 17, 15, 0, 0)
    const todayIso = new Date(2026, 11, 17, 10, 0, 0).toISOString()
    const yesterdayIso = new Date(2026, 11, 16, 10, 0, 0).toISOString()

    const sessions = [
      {
        id: 's1',
        agentId: 'a1',
        name: 'Today 1',
        status: 'COMPLETED',
        messageCount: 4,
        createdTime: todayIso,
        updatedTime: todayIso,
      },
      {
        id: 's2',
        agentId: 'a1',
        name: 'Today 2',
        status: 'RUNNING',
        messageCount: 1,
        createdTime: todayIso,
        updatedTime: todayIso,
      },
      {
        id: 's3',
        agentId: 'a1',
        name: 'Yesterday',
        status: 'COMPLETED',
        messageCount: 6,
        createdTime: yesterdayIso,
        updatedTime: yesterdayIso,
      },
    ] as HomeSession[]

    expect(
      computeTodaySummary({
        sessions,
        approvalsWaiting: 2,
        thingsLearned: 5,
        now,
      })
    ).toEqual({
      chatsHandled: 2,
      tasksDone: 1,
      approvalsWaiting: 2,
      thingsLearned: 5,
    })
  })
})
