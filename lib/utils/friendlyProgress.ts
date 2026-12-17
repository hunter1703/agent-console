import type { ActiveToolCall } from '@/lib/store/chat'
import type { Plan } from '@/types/planning'

export interface FriendlyProgressSummary {
  label: string
  status: 'running' | 'completed' | 'failed'
}

function countWebSources(result: unknown): number {
  if (!result || typeof result !== 'object') return 0
  if (Array.isArray(result)) return result.length

  const obj = result as Record<string, unknown>
  const web = obj.web as Record<string, unknown> | undefined
  if (web && Array.isArray(web.results)) {
    return web.results.length
  }

  const innerResult = obj.result as Record<string, unknown> | undefined
  const grounding = (obj.grounding || innerResult?.grounding) as
    | Record<string, unknown>
    | undefined
  if (grounding && Array.isArray(grounding.generic)) {
    let snippetCount = 0
    for (const item of grounding.generic) {
      const snippets = (item as Record<string, unknown>)?.snippets
      if (Array.isArray(snippets)) snippetCount += snippets.length
    }
    if (snippetCount > 0) return snippetCount
  }

  if (Array.isArray(obj.results)) return obj.results.length
  if (Array.isArray(obj.items)) return obj.items.length
  return 0
}

function countKnowledgeChunks(result: unknown): number {
  if (!result || typeof result !== 'object') return 0
  const obj = result as Record<string, unknown>
  if (Array.isArray(obj.chunks)) return obj.chunks.length
  if (Array.isArray(obj.documents)) return obj.documents.length
  if (Array.isArray(obj.results)) return obj.results.length
  return 0
}

/**
 * Converts a technical tool call into one plain-English progress line.
 */
export function getFriendlyToolProgress(
  toolCall: Pick<ActiveToolCall, 'toolName' | 'status' | 'arguments' | 'result'>
): FriendlyProgressSummary {
  const name = (toolCall.toolName || '').toLowerCase()
  const status: FriendlyProgressSummary['status'] =
    toolCall.status === 'failed'
      ? 'failed'
      : toolCall.status === 'completed'
        ? 'completed'
        : 'running'

  if (/(web_search|brave|google_search|web_research|tavily)/.test(name)) {
    if (status === 'running') return { label: 'Searching the web…', status }
    if (status === 'failed') return { label: "Couldn't finish searching the web", status }
    const count = countWebSources(toolCall.result)
    return {
      label: count > 0 ? `Found ${count} ${count === 1 ? 'source' : 'sources'}` : 'Finished searching the web',
      status,
    }
  }

  if (/(knowledge|read_doc|fetch_doc)/.test(name)) {
    if (status === 'running') return { label: 'Checking your documents…', status }
    if (status === 'failed') return { label: "Couldn't read that document", status }
    const count = countKnowledgeChunks(toolCall.result)
    return {
      label: count > 0 ? `Found ${count} helpful ${count === 1 ? 'note' : 'notes'}` : 'Checked your documents',
      status,
    }
  }

  if (name === 'open_file') {
    if (status === 'running') return { label: 'Opening a file…', status }
    if (status === 'failed') return { label: "Couldn't open that file", status }
    return { label: 'Opened file', status }
  }

  if (/(spawn_agent|delegate|subagent|agent)/.test(name)) {
    if (status === 'running') return { label: 'Working with a specialist helper…', status }
    if (status === 'failed') return { label: "Couldn't complete that helper step", status }
    return { label: 'Helper finished its part', status }
  }

  if (/(gmail|email|mail)/.test(name)) {
    if (status === 'running') return { label: 'Checking your email…', status }
    if (status === 'failed') return { label: "Couldn't reach your email", status }
    return { label: 'Finished email step', status }
  }

  if (/(calendar|gcalendar|schedule)/.test(name)) {
    if (status === 'running') return { label: 'Checking your calendar…', status }
    if (status === 'failed') return { label: "Couldn't reach your calendar", status }
    return { label: 'Checked your calendar', status }
  }

  if (/(write|draft|compose|generate|post)/.test(name)) {
    if (status === 'running') return { label: 'Writing your answer…', status }
    if (status === 'failed') return { label: "Couldn't finish writing", status }
    return { label: 'Finished writing', status }
  }

  if (status === 'running') return { label: 'Working on this step…', status }
  if (status === 'failed') return { label: "Couldn't finish this step", status }
  return { label: 'Completed step', status }
}

/**
 * Converts a multi-step plan into one plain-English progress line.
 */
export function getFriendlyPlanProgress(plan: Plan): FriendlyProgressSummary {
  const tasks = plan.tasks || []
  const completedCount = tasks.filter(t => t.status === 'COMPLETED').length
  const failedTask = tasks.find(t => t.status === 'FAILED')
  const activeTask = tasks.find(t => t.status === 'IN_PROGRESS')

  if (failedTask || plan.status === 'FAILED') {
    return {
      label: failedTask?.goal || "Couldn't finish one of the steps",
      status: 'failed',
    }
  }

  if (plan.status === 'COMPLETED' || (tasks.length > 0 && completedCount === tasks.length)) {
    return {
      label:
        tasks.length > 0
          ? `Finished all ${tasks.length} ${tasks.length === 1 ? 'step' : 'steps'}`
          : 'Finished your plan',
      status: 'completed',
    }
  }

  if (activeTask?.goal) {
    return { label: `${activeTask.goal}…`, status: 'running' }
  }

  if (tasks.length > 0) {
    return {
      label: `Step ${Math.min(completedCount + 1, tasks.length)} of ${tasks.length}…`,
      status: 'running',
    }
  }

  return { label: 'Writing your answer…', status: 'running' }
}
