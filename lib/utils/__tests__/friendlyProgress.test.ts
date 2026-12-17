import { describe, it, expect } from 'vitest'
import { getFriendlyPlanProgress, getFriendlyToolProgress } from '../friendlyProgress'
import type { Plan } from '@/types/planning'

describe('getFriendlyToolProgress', () => {
  it('translates web search tools into plain progress lines', () => {
    expect(
      getFriendlyToolProgress({
        toolName: 'brave_web_search',
        status: 'running',
      })
    ).toEqual({ label: 'Searching the web…', status: 'running' })

    expect(
      getFriendlyToolProgress({
        toolName: 'brave_web_search',
        status: 'completed',
        result: {
          web: {
            results: [{ title: 'A' }, { title: 'B' }, { title: 'C' }],
          },
        },
      })
    ).toEqual({ label: 'Found 3 sources', status: 'completed' })
  })

  it('translates knowledge and file tools into plain English', () => {
    expect(
      getFriendlyToolProgress({
        toolName: 'search_knowledge',
        status: 'running',
      })
    ).toEqual({ label: 'Checking your documents…', status: 'running' })

    expect(
      getFriendlyToolProgress({
        toolName: 'open_file',
        status: 'completed',
      })
    ).toEqual({ label: 'Opened file', status: 'completed' })
  })
})

describe('getFriendlyPlanProgress', () => {
  it('summarizes active and completed plans plainly', () => {
    const inProgressPlan: Plan = {
      planId: 'p1',
      title: 'Campaign',
      goal: 'Launch post',
      status: 'IN_PROGRESS',
      tasks: [
        { name: 't1', goal: 'Gathering facts', description: '', status: 'COMPLETED' },
        { name: 't2', goal: 'Writing your answer', description: '', status: 'IN_PROGRESS' },
      ],
    }

    expect(getFriendlyPlanProgress(inProgressPlan)).toEqual({
      label: 'Writing your answer…',
      status: 'running',
    })

    const completedPlan: Plan = {
      ...inProgressPlan,
      status: 'COMPLETED',
      tasks: inProgressPlan.tasks.map(t => ({ ...t, status: 'COMPLETED' })),
    }

    expect(getFriendlyPlanProgress(completedPlan)).toEqual({
      label: 'Finished all 2 steps',
      status: 'completed',
    })
  })
})
