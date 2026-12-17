import { getFriendlyAppInfo } from '@/lib/constants/apps'

export interface FriendlyApprovalCopy {
  question: string
  preview?: string
  wasRewritten: boolean
}

function ensureQuestionMark(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return 'Is it okay to go ahead with this?'
  return /[?!.]$/.test(trimmed) ? trimmed : `${trimmed}?`
}

/**
 * Converts technical tool-approval prompts into warm, plain-English questions
 * (for example, "Post this on Instagram?").
 */
export function formatFriendlyApprovalQuestion(
  rawQuestion: string,
  linkedToolName?: string
): FriendlyApprovalCopy {
  const raw = (rawQuestion || '').trim()
  const context = `${raw} ${linkedToolName || ''}`
    .replace(/[_-]+/g, ' ')
    .toLowerCase()

  if (/\binstagram\b/.test(context) && /\b(post|publish|upload|share)\b/.test(context)) {
    return {
      question: 'Post this on Instagram?',
      preview: raw !== 'Post this on Instagram?' ? raw : undefined,
      wasRewritten: raw !== 'Post this on Instagram?',
    }
  }

  if (/\b(gmail|email|mail)\b/.test(context) && /\b(send|sending|reply|forward)\b/.test(context)) {
    return {
      question: 'Send this email?',
      preview: raw !== 'Send this email?' ? raw : undefined,
      wasRewritten: raw !== 'Send this email?',
    }
  }

  if (/\b(gcalendar|calendar|meeting|event)\b/.test(context) && /\b(create|add|schedule|book|update)\b/.test(context)) {
    return {
      question: 'Add this to Google Calendar?',
      preview: raw !== 'Add this to Google Calendar?' ? raw : undefined,
      wasRewritten: raw !== 'Add this to Google Calendar?',
    }
  }

  if (/\b(whatsapp|slack|message|sms)\b/.test(context) && /\b(send|post|reply)\b/.test(context)) {
    const channel = /\bwhatsapp\b/.test(context)
      ? 'WhatsApp'
      : /\bslack\b/.test(context)
        ? 'Slack'
        : 'this message'
    const question = channel === 'this message' ? 'Send this message?' : `Send this on ${channel}?`
    return {
      question,
      preview: raw !== question ? raw : undefined,
      wasRewritten: raw !== question,
    }
  }

  if (/\b(delete|remove|erase)\b/.test(context)) {
    return {
      question: 'Delete this item?',
      preview: raw,
      wasRewritten: raw !== 'Delete this item?',
    }
  }

  const toolCallMatch = raw.match(
    /^(?:approve(?:\s+execution\s+of)?|confirm(?:\s+execution\s+of)?|allow)\s+(?:tool\s+)?['"`]?([a-z0-9_-]+)['"`]?(?:\s+with.*)?$/i
  )
  if (toolCallMatch) {
    const appName = getFriendlyAppInfo(toolCallMatch[1]).name
    const question = `Allow ${appName} to do this?`
    return {
      question,
      preview: raw,
      wasRewritten: true,
    }
  }

  const cleaned = raw
    .replace(/^(?:approval\s*required|confirm\s*action|tool\s*call)\s*[:\-]\s*/i, '')
    .trim()

  const question = ensureQuestionMark(cleaned)
  return {
    question,
    preview: question !== raw ? raw : undefined,
    wasRewritten: question !== raw,
  }
}
