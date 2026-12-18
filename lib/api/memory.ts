import { apiClient } from './client'

export const ENABLE_MEMORY_API = process.env.NEXT_PUBLIC_ENABLE_MEMORY_API === 'true'
export const ENABLE_MEMORY_PANEL = process.env.NEXT_PUBLIC_ENABLE_MEMORY_PANEL !== 'false'

/** Returns true only when the live backend memory endpoint is enabled (never sample preview). */
export function isLiveMemoryApiEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_MEMORY_API === 'true'
}

export interface MemoryFact {
  id: string
  subject: string
  fact: string
  source: string
  createdAt: string
  sessionId?: string
}

// Fictional sample memories used only while the backend memory API flag is off.
const DEFAULT_SAMPLE_MEMORIES: MemoryFact[] = [
  {
    id: 'sample-mem-1',
    subject: 'Your Business',
    fact: 'Your shop is Sunrise Bakery, open Tuesday to Sunday.',
    source: 'Chat with Marketing Helper',
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'sample-mem-2',
    subject: 'Your Business',
    fact: 'Brand voice is warm, neighborly, and free of technical jargon.',
    source: 'Chat with Social Writer',
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'sample-mem-3',
    subject: 'Writing & Style',
    fact: 'Keep social captions short (under 3 sentences).',
    source: 'Chat with Social Writer',
    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'sample-mem-4',
    subject: 'Schedule',
    fact: 'Morning prep hours are 8 AM to 10 AM — avoid scheduling calls then.',
    source: 'Chat with Calendar Helper',
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
]

let previewMemoriesStore: MemoryFact[] = [...DEFAULT_SAMPLE_MEMORIES]

export function resetPreviewMemoriesForTest(): void {
  previewMemoriesStore = [...DEFAULT_SAMPLE_MEMORIES]
}

export async function listMemories(): Promise<MemoryFact[]> {
  if (!ENABLE_MEMORY_PANEL) return []
  if (ENABLE_MEMORY_API) {
    const res = await apiClient.get<{ items: MemoryFact[] }>('/v1/memory')
    return Array.isArray(res?.items) ? res.items : []
  }
  return [...previewMemoriesStore]
}

export async function forgetMemory(memoryId: string): Promise<void> {
  if (!ENABLE_MEMORY_PANEL) return
  if (ENABLE_MEMORY_API) {
    await apiClient.delete<void>(`/v1/memory/${encodeURIComponent(memoryId)}`)
    return
  }
  previewMemoriesStore = previewMemoriesStore.filter(item => item.id !== memoryId)
}

export async function saveMemory(
  fact: Omit<MemoryFact, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<MemoryFact> {
  const entry: MemoryFact = {
    id: fact.id || `mem-${Date.now()}`,
    subject: fact.subject,
    fact: fact.fact,
    source: fact.source,
    sessionId: fact.sessionId,
    createdAt: fact.createdAt || new Date().toISOString(),
  }

  if (!ENABLE_MEMORY_PANEL) return entry
  if (ENABLE_MEMORY_API) {
    return apiClient.post<MemoryFact>('/v1/memory', entry)
  }

  previewMemoriesStore = [entry, ...previewMemoriesStore.filter(m => m.id !== entry.id)]
  return entry
}
