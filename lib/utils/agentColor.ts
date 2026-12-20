export interface AgentColorPalette {
  hue: 'blue' | 'teal' | 'violet' | 'indigo' | 'emerald' | 'sky' | 'fuchsia' | 'slate'
  pillClass: string
  avatarClass: string
}

const CALM_PALETTES: readonly AgentColorPalette[] = [
  {
    hue: 'blue',
    pillClass:
      'bg-blue-500/15 text-blue-700 dark:bg-blue-400/15 dark:text-blue-200 border border-blue-500/20',
    avatarClass:
      'bg-blue-500/15 text-blue-800 dark:bg-blue-400/20 dark:text-blue-100 border border-blue-500/25',
  },
  {
    hue: 'teal',
    pillClass:
      'bg-teal-500/15 text-teal-700 dark:bg-teal-400/15 dark:text-teal-200 border border-teal-500/20',
    avatarClass:
      'bg-teal-500/15 text-teal-800 dark:bg-teal-400/20 dark:text-teal-100 border border-teal-500/25',
  },
  {
    hue: 'violet',
    pillClass:
      'bg-violet-500/15 text-violet-700 dark:bg-violet-400/15 dark:text-violet-200 border border-violet-500/20',
    avatarClass:
      'bg-violet-500/15 text-violet-800 dark:bg-violet-400/20 dark:text-violet-100 border border-violet-500/25',
  },
  {
    hue: 'indigo',
    pillClass:
      'bg-indigo-500/15 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200 border border-indigo-500/20',
    avatarClass:
      'bg-indigo-500/15 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-100 border border-indigo-500/25',
  },
  {
    hue: 'emerald',
    pillClass:
      'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-200 border border-emerald-500/20',
    avatarClass:
      'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-100 border border-emerald-500/25',
  },
  {
    hue: 'sky',
    pillClass:
      'bg-sky-500/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-200 border border-sky-500/20',
    avatarClass:
      'bg-sky-500/15 text-sky-800 dark:bg-sky-400/20 dark:text-sky-100 border border-sky-500/25',
  },
  {
    hue: 'fuchsia',
    pillClass:
      'bg-fuchsia-500/15 text-fuchsia-700 dark:bg-fuchsia-400/15 dark:text-fuchsia-200 border border-fuchsia-500/20',
    avatarClass:
      'bg-fuchsia-500/15 text-fuchsia-800 dark:bg-fuchsia-400/20 dark:text-fuchsia-100 border border-fuchsia-500/25',
  },
  {
    hue: 'slate',
    pillClass:
      'bg-slate-500/15 text-slate-700 dark:bg-slate-400/15 dark:text-slate-200 border border-slate-500/20',
    avatarClass:
      'bg-slate-500/15 text-slate-800 dark:bg-slate-400/20 dark:text-slate-100 border border-slate-500/25',
  },
] as const

const FALLBACK_PALETTE = CALM_PALETTES[CALM_PALETTES.length - 1]

/**
 * Hashes an agent name or id to a calm, high-contrast hue (never red, yellow, or orange).
 */
export function getAgentColorClasses(key?: string | null): AgentColorPalette {
  const normalized = key?.trim()
  if (!normalized || normalized === 'Unknown Agent' || normalized === 'Loading...') {
    return FALLBACK_PALETTE
  }

  let hash = 0
  for (let i = 0; i < normalized.length; i++) {
    hash = ((hash << 5) - hash + normalized.charCodeAt(i)) & 0xffffffff
  }
  return CALM_PALETTES[Math.abs(hash) % CALM_PALETTES.length]
}

export function getAgentColor(key?: string | null): string {
  return getAgentColorClasses(key).pillClass
}
