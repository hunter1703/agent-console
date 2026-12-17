import { getFriendlyAppInfo } from '@/lib/constants/apps'

export interface FriendlyErrorDetails {
  title: string
  message: string
  actionLabel: string
  actionHref?: string
}

const KNOWN_APP_KEYS = [
  'gmail',
  'gcalendar',
  'google_calendar',
  'gdrive',
  'google_drive',
  'gsheets',
  'gdocs',
  'brave',
  'instagram',
  'whatsapp',
  'slack',
  'notion',
  'github',
  'linear',
  'zoom',
  'hubspot',
  'stripe',
] as const

function extractErrorMessage(err: unknown): string {
  if (!err) return ''
  if (typeof err === 'string') return err
  if (err instanceof Error) return err.message
  const obj = err as { message?: string; error?: string }
  return obj.message || obj.error || ''
}

function extractStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined
  const status = (err as { status?: unknown }).status
  return typeof status === 'number' ? status : undefined
}

/**
 * Turns technical API/network errors into plain, calm English with one clear next step.
 */
export function formatFriendlyError(
  err: unknown,
  subject: string = 'this page'
): FriendlyErrorDetails {
  const rawMessage = extractErrorMessage(err)
  const lower = rawMessage.toLowerCase()
  const status = extractStatus(err)

  // App/connector failures (e.g. "gmail oauth expired" -> "I couldn't reach Gmail. Reconnect?")
  const matchedApp = KNOWN_APP_KEYS.find((key) =>
    lower.replace(/[_-]+/g, ' ').includes(key.replace(/[_-]+/g, ' '))
  )
  if (matchedApp) {
    const appName = getFriendlyAppInfo(matchedApp).name
    return {
      title: `I couldn't reach ${appName}`,
      message: `I couldn't reach ${appName}. Reconnect?`,
      actionLabel: `Reconnect ${appName}`,
      actionHref: '/connections',
    }
  }

  if (status === 401 || status === 403 || /\b(unauthorized|forbidden|session expired)\b/.test(lower)) {
    return {
      title: 'Please sign in again',
      message: 'Your session timed out for your safety. Sign in again to pick up right where you left off.',
      actionLabel: 'Sign in',
      actionHref: '/login',
    }
  }

  if (/\b(timeout|timed out|etimedout)\b/.test(lower)) {
    return {
      title: 'That took a bit too long',
      message: `Loading ${subject} timed out. Please try again in a moment.`,
      actionLabel: 'Try again',
    }
  }

  if (/\b(network|failed to fetch|econnrefused|offline|load failed)\b/.test(lower)) {
    return {
      title: "I couldn't connect right now",
      message: `I couldn't load ${subject} because the connection didn't go through. Check your internet and try again.`,
      actionLabel: 'Try again',
    }
  }

  if (status === 404 || /\bnot found\b/.test(lower)) {
    return {
      title: "I couldn't find that",
      message: `We couldn't find ${subject}. It may have been removed or moved.`,
      actionLabel: 'Go Home',
      actionHref: '/dashboard',
    }
  }

  return {
    title: `Couldn't load ${subject}`,
    message: `Something got in the way while loading ${subject}. Please try again.`,
    actionLabel: 'Try again',
  }
}
