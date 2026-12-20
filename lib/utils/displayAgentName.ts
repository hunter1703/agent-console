/**
 * User-facing agent display name and unique avatar initials helpers.
 * Never mutates underlying agent IDs or API payloads.
 */

export function displayAgentName(name?: string | null, fallback = 'Assistant'): string {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed) return fallback

  const stripped = trimmed.replace(/\s+agent$/i, '').trim()
  return stripped || trimmed
}

function extractWords(displayName: string): string[] {
  return displayName
    .split(/[^a-zA-Z0-9]+/)
    .map((word) => word.trim())
    .filter(Boolean)
}

function buildInitialCandidates(rawName?: string | null): string[] {
  const cleanName = displayAgentName(rawName, 'Assistant')
  const words = extractWords(cleanName)
  if (words.length === 0) return ['AS']

  const candidates: string[] = []
  const add = (value: string) => {
    const upper = value.toUpperCase()
    if (upper && !candidates.includes(upper)) {
      candidates.push(upper)
    }
  }

  if (words.length === 1) {
    const word = words[0]
    add(word.slice(0, 2))
    for (let i = 1; i < word.length; i++) {
      add(word[0] + word[i])
    }
    add(word.slice(0, 1))
    return candidates
  }

  // Primary: first letters of first two words (e.g. "Social Media Manager" -> "SM")
  add(words[0][0] + words[1][0])

  // Secondary: first letter + last word initial if 3+ words (e.g. "Social Media Manager" -> "SG"? wait -> w[0][0]+w[last][0])
  if (words.length >= 3) {
    add(words[0][0] + words[words.length - 1][0])
  }

  // Fallback when colliding: first two letters of the second word (e.g. "Social Media" -> "ME")
  if (words[1].length >= 2) {
    add(words[1].slice(0, 2))
  }

  // First two letters of the first word (e.g. "Story" -> "ST")
  if (words[0].length >= 2) {
    add(words[0].slice(0, 2))
  }

  // Remaining distinct 2-letter combinations across words
  const flatChars = words.join('')
  for (let i = 1; i < flatChars.length; i++) {
    add(words[0][0] + flatChars[i])
  }

  return candidates
}

export function getAgentInitials(name?: string | null): string {
  return buildInitialCandidates(name)[0] ?? 'AS'
}

/**
 * Compute unique avatar initials across a list of visible agents.
 * Keys the returned record by `agent.id` (falling back to index string when id is absent).
 */
export function getUniqueAgentInitials(
  agents: Array<{ id?: string; name?: string | null; displayName?: string | null }>
): Record<string, string> {
  const used = new Set<string>()
  const result: Record<string, string> = {}

  agents.forEach((agent, index) => {
    const key = agent.id || String(index)
    const sourceName = agent.displayName || agent.name
    const candidates = buildInitialCandidates(sourceName)
    let chosen = candidates.find((candidate) => !used.has(candidate))

    if (!chosen) {
      const base = candidates[0]?.[0] ?? 'A'
      for (let i = 1; i <= 99; i++) {
        const numbered = `${base}${i}`
        if (!used.has(numbered)) {
          chosen = numbered
          break
        }
      }
      chosen = chosen || candidates[0] || 'AS'
    }

    used.add(chosen)
    result[key] = chosen
  })

  return result
}
