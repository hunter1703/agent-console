export type CelebrationMilestone = 'first_task_completed' | 'all_approvals_cleared'

const STORAGE_PREFIX = 'agent-console:celebrated:'

/**
 * Returns true the first time a one-time milestone is reached (persisted in localStorage)
 * so celebrations happen sparingly on real wins rather than every page load.
 */
export function claimOneTimeCelebration(milestone: CelebrationMilestone): boolean {
  if (typeof window === 'undefined') return false
  try {
    const key = `${STORAGE_PREFIX}${milestone}`
    if (window.localStorage.getItem(key) === '1') {
      return false
    }
    window.localStorage.setItem(key, '1')
    return true
  } catch {
    return false
  }
}

export function resetCelebrationsForTest(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}first_task_completed`)
    window.localStorage.removeItem(`${STORAGE_PREFIX}all_approvals_cleared`)
  } catch {
    // Ignore storage errors
  }
}
