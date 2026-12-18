import type { Agent as ApiAgent, Session as ApiSession } from '@/lib/api/services'

export type HomeAgent = ApiAgent & {
  agentId?: string
  tags?: string[]
  metadata?: Record<string, unknown>
  isActive?: boolean
  lastUsed?: string
}

export type HomeSession = Omit<ApiSession, 'createdTime' | 'updatedTime'> & {
  createdTime?: string | number
  updatedTime?: string | number
  messageCount?: number
}

export type AgentJobGroupKey =
  | 'customer_social'
  | 'inbox_calendar'
  | 'research_insights'
  | 'writing_creative'
  | 'tech_builders'
  | 'general_helpers'

export interface AgentJobGroup {
  key: AgentJobGroupKey
  label: string
  agents: HomeAgent[]
}

export interface TodaySummaryMetrics {
  chatsHandled: number
  tasksDone: number
  approvalsWaiting: number
  thingsLearned: number
}

const JOB_LABELS: Record<AgentJobGroupKey, string> = {
  customer_social: 'Customer & Social',
  inbox_calendar: 'Inbox & Calendar',
  research_insights: 'Research & Insights',
  writing_creative: 'Writing & Creative',
  tech_builders: 'Tech & Builders',
  general_helpers: 'Everyday Helpers',
}

const JOB_PRIORITY: Record<AgentJobGroupKey, number> = {
  customer_social: 60,
  inbox_calendar: 55,
  research_insights: 45,
  writing_creative: 40,
  general_helpers: 30,
  tech_builders: 20,
}

/**
 * Identifies internal, debug, sandbox, classifier, sub-step, or test agents so
 * they can be hidden from everyday users (and shown only to admins).
 */
export function isInternalOrTestAgent(agent: Partial<HomeAgent>): boolean {
  const meta = (agent.metadata || {}) as Record<string, unknown>
  if (
    meta.internal === true ||
    meta.isTest === true ||
    meta.visibility === 'internal' ||
    meta.subagent === true ||
    meta.isSubagent === true
  ) {
    return true
  }

  const fields = [
    agent.id,
    agent.agentId,
    agent.name,
    agent.displayName,
    ...(agent.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')

  if (
    /\b(test|testing|eval|benchmark|sandbox|debug|internal|fixture|dummy|poc|staging|qa|classifier|classifiers|subagent)\b/.test(
      fields
    ) ||
    /\bstory\s*phase\b/.test(fields) ||
    /\b(phase|step)\s*\d+\b/.test(fields)
  ) {
    return true
  }

  const description = (agent.description || '').toLowerCase().replace(/[_-]+/g, ' ')
  return /\b(internal\s+(use|only|agent|step|classifier)|sub\s*agent)\b/.test(description)
}

/**
 * Filters agents for the active user role, hiding internal/test agents
 * (including classifiers and Story Phase steps) from non-admins.
 */
export function filterVisibleAgents<T extends Partial<HomeAgent>>(
  agents: T[],
  options: { includeInternal: boolean }
): T[] {
  return options.includeInternal
    ? [...agents]
    : agents.filter((agent) => !isInternalOrTestAgent(agent))
}

export function classifyAgentJob(agent: Partial<HomeAgent>): AgentJobGroupKey {
  const text = [
    agent.name,
    agent.displayName,
    agent.description,
    ...(agent.tools || []),
    ...(agent.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')

  if (/\b(instagram|social|marketing|campaign|content|brand|caption|sales|crm|support|customer|lead)\b/.test(text)) {
    return 'customer_social'
  }
  if (/\b(gmail|email|inbox|calendar|gcalendar|schedule|meeting|reminder|appointment)\b/.test(text)) {
    return 'inbox_calendar'
  }
  if (/\b(research|brave|web search|search|news|market|report|analy[sz]e|data)\b/.test(text)) {
    return 'research_insights'
  }
  if (/\b(story|stories|write|writing|blog|novel|copy|creative|draft)\b/.test(text)) {
    return 'writing_creative'
  }
  if (/\b(code|coding|developer|engineer|programming|debug|github|sql|python|typescript|software)\b/.test(text)) {
    return 'tech_builders'
  }
  return 'general_helpers'
}

export function scoreAgentImportance(agent: Partial<HomeAgent>): number {
  const meta = (agent.metadata || {}) as Record<string, unknown>
  let score = JOB_PRIORITY[classifyAgentJob(agent)]

  if (typeof meta.priority === 'number') {
    score += meta.priority * 10
  }
  if (meta.featured === true || meta.primary === true) {
    score += 100
  }
  if (agent.isActive !== false) {
    score += 5
  }
  if (agent.lastUsed) {
    score += 15
  }
  return score
}

/**
 * Filters out test/internal agents for normal users, sorts most important first,
 * and groups agents by their job role.
 */
export function groupAgentsByJob(
  agents: HomeAgent[],
  options: { includeInternal: boolean }
): { orderedAgents: HomeAgent[]; groups: AgentJobGroup[] } {
  const visible = filterVisibleAgents(agents, options)

  visible.sort((a, b) => {
    const scoreDiff = scoreAgentImportance(b) - scoreAgentImportance(a)
    if (scoreDiff !== 0) return scoreDiff
    const timeA = new Date(a.updatedTime || a.createdTime || 0).getTime()
    const timeB = new Date(b.updatedTime || b.createdTime || 0).getTime()
    return timeB - timeA
  })

  const groupMap = new Map<AgentJobGroupKey, HomeAgent[]>()
  for (const agent of visible) {
    const key = classifyAgentJob(agent)
    const list = groupMap.get(key) || []
    list.push(agent)
    groupMap.set(key, list)
  }

  // Order groups by the importance of their highest-ranked agent (so the #1 agent's group leads)
  const groups: AgentJobGroup[] = Array.from(groupMap.entries())
    .sort((a, b) => scoreAgentImportance(b[1][0]) - scoreAgentImportance(a[1][0]))
    .map(([key, groupAgents]) => ({
      key,
      label: JOB_LABELS[key],
      agents: groupAgents,
    }))

  return { orderedAgents: visible, groups }
}

function isSameLocalDay(value: string | number | undefined, reference: Date): boolean {
  if (value === undefined || value === null || value === '') return false
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return false
  return (
    parsed.getFullYear() === reference.getFullYear() &&
    parsed.getMonth() === reference.getMonth() &&
    parsed.getDate() === reference.getDate()
  )
}

export function computeTodaySummary({
  sessions,
  approvalsWaiting,
  thingsLearned,
  now = new Date(),
}: {
  sessions: HomeSession[]
  approvalsWaiting: number
  thingsLearned: number
  now?: Date
}): TodaySummaryMetrics {
  const todaysSessions = sessions.filter(
    (s) => isSameLocalDay(s.updatedTime, now) || isSameLocalDay(s.createdTime, now)
  )

  const tasksDone = todaysSessions.filter((s) => {
    const status = String(s.status || '').toUpperCase()
    return status === 'COMPLETED' || (typeof s.messageCount === 'number' && s.messageCount >= 2)
  }).length

  return {
    chatsHandled: todaysSessions.length,
    tasksDone,
    approvalsWaiting,
    thingsLearned,
  }
}
