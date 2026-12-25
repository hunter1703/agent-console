'use client'

import { useId, useRef } from 'react'
import type { LayoutField } from '@/lib/types/schema'
import { getFriendlyFieldLabel } from '@/lib/constants/apps'

interface RadioWidgetProps {
  field: LayoutField
  value: string | null | undefined
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
  labelId?: string
}

/**
 * Accessible radio group widget for schema fields using widget type `RADIO`.
 * Uses the same string `options` source and selected value format as `SELECT`.
 */
export function RadioWidget({
  field,
  value,
  onChange,
  error,
  disabled,
  labelId,
}: RadioWidgetProps) {
  const uid = useId()
  const optionRefs = useRef<Array<HTMLInputElement | null>>([])
  const options = field.options || []
  const selectedValue = typeof value === 'string' ? value : ''

  const friendlyLabel = field.label ? getFriendlyFieldLabel(field.label) : ''
  const shouldRenderInternalLabel = !labelId && Boolean(friendlyLabel.trim())
  const internalLabelId = `radio-label-${uid}`
  const effectiveLabelId = labelId || (shouldRenderInternalLabel ? internalLabelId : undefined)
  const errorId = `radio-error-${uid}`
  const groupName = `radio-group-${uid}`

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (disabled || options.length === 0) return

    let nextIndex: number | null = null
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIndex = (index + 1) % options.length
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + options.length) % options.length
    }

    if (nextIndex === null) return

    e.preventDefault()
    const nextOption = options[nextIndex]
    optionRefs.current[nextIndex]?.focus()
    onChange(nextOption)
  }

  return (
    <div className="space-y-1.5">
      {shouldRenderInternalLabel && (
        <span
          id={internalLabelId}
          className="block text-sm font-medium text-text-primary"
        >
          {friendlyLabel}
        </span>
      )}

      {options.length === 0 ? (
        <div
          role="radiogroup"
          aria-labelledby={effectiveLabelId}
          aria-label={!effectiveLabelId ? 'Choose an option' : undefined}
          className="text-sm text-text-tertiary"
        >
          No options available
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-labelledby={effectiveLabelId}
          aria-label={!effectiveLabelId ? 'Choose an option' : undefined}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          className="flex flex-col sm:flex-row sm:flex-wrap gap-2"
        >
          {options.map((option, index) => {
            const isSelected = selectedValue === option
            return (
              <label
                key={option}
                className={`
                  inline-flex items-center gap-2.5 min-h-11 px-4 py-2 rounded-lg border transition-colors
                  ${error && !isSelected
                    ? 'border-error/60 bg-background text-text-primary'
                    : isSelected
                      ? 'border-primary bg-primary-light/40 text-text-primary font-medium'
                      : 'border-border-subtle bg-background text-text-primary hover:border-border-medium'
                  }
                  ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
              >
                <input
                  ref={(el) => {
                    optionRefs.current[index] = el
                  }}
                  type="radio"
                  name={groupName}
                  value={option}
                  checked={isSelected}
                  disabled={disabled}
                  onChange={() => {
                    if (!disabled) {
                      onChange(option)
                    }
                  }}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  className="w-4 h-4 accent-primary cursor-pointer disabled:cursor-not-allowed"
                />
                <span className="text-sm leading-snug">{option}</span>
              </label>
            )
          })}
        </div>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
    </div>
  )
}
