import type { Agent } from '@/lib/api/types'

export type StarterPromptCategory =
  | 'coding'
  | 'marketing'
  | 'productivity'
  | 'research'
  | 'writing'
  | 'support'
  | 'general'

export interface StarterPromptSpec {
  category: StarterPromptCategory
  text: string
  prompt: string
}

export function formatFirstNameToken(raw: string): string | null {
  const cleaned = raw.trim()
  if (!cleaned) return null
  const withoutDomain = cleaned.includes('@') ? cleaned.split('@')[0] : cleaned
  const first = withoutDomain.split(/[\s._+-]+/).find(Boolean)
  if (!first) return null
  // Capitalize all-lowercase usernames/email prefixes (e.g. "megh" -> "Megh")
  if (first === first.toLowerCase()) {
    return first.charAt(0).toUpperCase() + first.slice(1)
  }
  return first
}

/**
 * Returns the formatted first name for a user record, or null if unavailable.
 */
export function getUserFirstName(user?: Record<string, unknown> | null): string | null {
  const raw = resolveUserName(user)
  return raw ? formatFirstNameToken(raw) : null
}

/**
 * Resolves the signed-in user's preferred name string across common user profile fields.
 */
export function resolveUserName(user?: Record<string, unknown> | null): string | null {
  if (!user) return null
  const candidates = [
    user.firstName,
    user.givenName,
    user.first_name,
    user.given_name,
    user.displayName,
    user.fullName,
    user.full_name,
    user.name,
    user.username,
    user.userName,
    user.preferred_username,
    user.email,
  ]

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim()
    }
  }
  return null
}

/**
 * Returns a warm time-of-day greeting using the user's first name when available.
 */
export function getTimeOfDayGreeting(
  displayName?: string | null,
  date: Date = new Date()
): string {
  const hour = date.getHours()
  const salutation =
    hour >= 5 && hour < 12
      ? 'Good morning'
      : hour >= 12 && hour < 17
        ? 'Good afternoon'
        : 'Good evening'

  const firstName = displayName ? formatFirstNameToken(displayName) : null
  return firstName ? `${salutation}, ${firstName}` : salutation
}

function extractBackendPrompts(agent?: Partial<Agent> | null): StarterPromptSpec[] {
  if (!agent) return []

  const record = agent as unknown as Record<string, unknown>
  const meta = (agent.metadata || {}) as Record<string, unknown>
  const candidates =
    record.starterPrompts ??
    record.suggestedPrompts ??
    record.examplePrompts ??
    meta.starterPrompts ??
    meta.suggestedPrompts ??
    meta.examplePrompts

  if (!Array.isArray(candidates)) return []

  const extracted: StarterPromptSpec[] = []
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim()) {
      const clean = item.trim()
      extracted.push({ category: 'general', text: clean, prompt: clean })
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>
      const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim() : ''
      const text =
        typeof obj.text === 'string' && obj.text.trim()
          ? obj.text.trim()
          : typeof obj.label === 'string' && obj.label.trim()
            ? obj.label.trim()
            : typeof obj.title === 'string' && obj.title.trim()
              ? obj.title.trim()
              : prompt
      if (text && prompt) {
        extracted.push({ category: 'general', text, prompt })
      }
    }
    if (extracted.length === 3) break
  }

  return extracted
}

function detectCategory(agent?: Partial<Agent> | null): StarterPromptCategory {
  if (!agent) return 'general'

  const haystack = [
    agent.name,
    agent.displayName,
    agent.description,
    ...(agent.tools || []),
    ...(agent.capabilities || []),
    ...(agent.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (/\b(code|coding|developer|engineer|programming|debug|github|repo|sql|python|typescript|software)\b/.test(haystack)) {
    return 'coding'
  }
  if (/\b(instagram|social|marketing|campaign|content|brand|caption|linkedin|post)\b/.test(haystack)) {
    return 'marketing'
  }
  if (/\b(gmail|email|inbox|calendar|gcalendar|schedule|meeting|appointment|reminder)\b/.test(haystack)) {
    return 'productivity'
  }
  if (/\b(research|web_search|brave|search|news|market|report|analy[sz]e|data)\b/.test(haystack)) {
    return 'research'
  }
  if (/\b(story|stories|write|writing|blog|novel|copywriter|creative)\b/.test(haystack)) {
    return 'writing'
  }
  if (/\b(support|customer|sales|crm|lead|invoice|order|helpdesk)\b/.test(haystack)) {
    return 'support'
  }
  return 'general'
}

const PROMPTS_BY_CATEGORY: Record<StarterPromptCategory, StarterPromptSpec[]> = {
  coding: [
    {
      category: 'coding',
      text: 'Help me build a feature',
      prompt: 'Can you help me design and write a clean implementation for...',
    },
    {
      category: 'coding',
      text: 'Debug an issue together',
      prompt: 'Here is an error I ran into — can you help me find the root cause?',
    },
    {
      category: 'coding',
      text: 'Review and simplify code',
      prompt: 'Can you review this snippet and suggest ways to make it cleaner?',
    },
  ],
  marketing: [
    {
      category: 'marketing',
      text: 'Draft a post for today',
      prompt: 'Can you draft an engaging social post about...',
    },
    {
      category: 'marketing',
      text: 'Plan this week’s content',
      prompt: 'Help me plan 3 post ideas for this week based on our business.',
    },
    {
      category: 'marketing',
      text: 'Write a catchy caption',
      prompt: 'Turn these notes into a short, friendly caption with a clear call to action:',
    },
  ],
  productivity: [
    {
      category: 'productivity',
      text: 'Check what needs my attention',
      prompt: 'Can you check my recent updates and summarize what needs a reply?',
    },
    {
      category: 'productivity',
      text: 'Plan my day and schedule',
      prompt: 'What is on my schedule today, and what should I prioritize first?',
    },
    {
      category: 'productivity',
      text: 'Draft a clear reply',
      prompt: 'Help me write a polite, clear reply to...',
    },
  ],
  research: [
    {
      category: 'research',
      text: 'Look up the latest on a topic',
      prompt: 'Can you research the latest updates on...',
    },
    {
      category: 'research',
      text: 'Compare my options',
      prompt: 'Can you compare the pros and cons of these options in simple terms?',
    },
    {
      category: 'research',
      text: 'Summarize key takeaways',
      prompt: 'Give me a short summary with the most important takeaways about...',
    },
  ],
  writing: [
    {
      category: 'writing',
      text: 'Start a fresh draft',
      prompt: 'Help me start writing a draft about...',
    },
    {
      category: 'writing',
      text: 'Brainstorm 3 creative angles',
      prompt: 'Can you brainstorm 3 fresh angles or storylines for...',
    },
    {
      category: 'writing',
      text: 'Polish and tighten my text',
      prompt: 'Can you make this clearer, warmer, and easier to read?',
    },
  ],
  support: [
    {
      category: 'support',
      text: 'Draft a customer reply',
      prompt: 'Help me write a warm, helpful response to a customer asking about...',
    },
    {
      category: 'support',
      text: 'Summarize open follow-ups',
      prompt: 'Help me organize today’s customer follow-ups by priority.',
    },
    {
      category: 'support',
      text: 'Create a quick checklist',
      prompt: 'Turn these customer steps into a clear checklist I can share.',
    },
  ],
  general: [
    {
      category: 'general',
      text: 'Help me brainstorm ideas',
      prompt: 'Can you help me brainstorm some fresh ideas for...',
    },
    {
      category: 'general',
      text: 'Summarize and simplify',
      prompt: 'Can you summarize this in plain, everyday language?',
    },
    {
      category: 'general',
      text: 'Plan my next steps',
      prompt: 'Help me break this goal into clear, practical steps.',
    },
  ],
}

function buildDescriptionTailoredPrompt(agent?: Partial<Agent> | null): StarterPromptSpec | null {
  const description = agent?.description?.trim()
  if (!description) return null
  const firstSentence = description.split(/[.!?]/)[0]?.trim()
  if (!firstSentence || firstSentence.length < 8) return null

  const shortTopic =
    firstSentence.length > 52 ? `${firstSentence.slice(0, 49).trim()}…` : firstSentence
  const agentName = agent?.displayName || agent?.name || 'your help'

  return {
    category: 'general',
    text: `Ask about: ${shortTopic}`,
    prompt: `Using ${agentName}, help me get started with: ${firstSentence}`,
  }
}

/**
 * Returns 3 starter prompts tailored to the selected agent.
 * Uses backend-provided starter prompts when available, otherwise builds
 * them from the agent's role/description — never showing coding prompts
 * for non-coding agents.
 */
export function getAgentStarterPrompts(agent?: Partial<Agent> | null): StarterPromptSpec[] {
  const backendPrompts = extractBackendPrompts(agent)
  if (backendPrompts.length >= 3) {
    return backendPrompts.slice(0, 3)
  }

  const category = detectCategory(agent)
  const categoryDefaults = [...PROMPTS_BY_CATEGORY[category]]

  if (category === 'general') {
    const tailored = buildDescriptionTailoredPrompt(agent)
    if (tailored) {
      categoryDefaults[0] = tailored
    }
  }

  const combined = [...backendPrompts]
  for (const fallback of categoryDefaults) {
    if (combined.length >= 3) break
    if (!combined.some(item => item.text === fallback.text)) {
      combined.push(fallback)
    }
  }

  return combined.slice(0, 3)
}
