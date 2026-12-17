'use client'

import { useEffect } from 'react'
import ConfettiExplosion from 'react-confetti-explosion'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { lightTheme } from '@/lib/constants/theme'

export interface WinCelebrationProps {
  active: boolean
  onComplete?: () => void
}

const CELEBRATION_COLORS = [
  lightTheme.primary,
  lightTheme.success,
  lightTheme.info,
  lightTheme.primaryLight,
]

const CELEBRATION_DURATION_MS = 2000

/**
 * Restraint-first confetti burst for genuine user milestones.
 * Skips animation when `prefers-reduced-motion` is enabled.
 */
export function WinCelebration({ active, onComplete }: WinCelebrationProps) {
  const { prefersReducedMotion } = useReducedMotion()

  useEffect(() => {
    if (!active || !onComplete) return
    const timer = setTimeout(onComplete, CELEBRATION_DURATION_MS)
    return () => clearTimeout(timer)
  }, [active, onComplete])

  if (!active || prefersReducedMotion) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      data-testid="win-celebration"
      className="fixed top-20 left-1/2 -translate-x-1/2 pointer-events-none z-50"
    >
      <ConfettiExplosion
        force={0.4}
        duration={CELEBRATION_DURATION_MS}
        particleCount={28}
        width={360}
        colors={CELEBRATION_COLORS}
      />
    </div>
  )
}
