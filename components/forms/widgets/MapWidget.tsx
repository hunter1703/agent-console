'use client'

import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { LayoutField } from '@/lib/types/schema'
import { WidgetFactory } from './WidgetFactory'

interface MapWidgetProps {
  field: LayoutField
  value: Record<string, string> | null | undefined
  onChange: (value: Record<string, string>) => void
  error?: string
  disabled?: boolean
  formData?: Record<string, unknown>
  itemData?: Record<string, unknown>
}

interface Entry {
  key: string | null
  value: string
}

// A map edited as entries, each key and value with the widget its field describes.
export function MapWidget({
  field,
  value,
  onChange,
  error,
  disabled,
  formData,
  itemData,
}: MapWidgetProps) {
  const toEntries = (map: Record<string, string> | null | undefined): Entry[] =>
    Object.entries(map || {}).map(([key, entryValue]) => ({ key, value: entryValue }))

  const [entries, setEntries] = useState<Entry[]>(toEntries(value))
  const serialized = JSON.stringify(value || {})

  // Follow the value when the form changes it from outside
  useEffect(() => {
    const kept = Object.fromEntries(
      entries.filter(entry => entry.key && entry.value).map(entry => [entry.key, entry.value])
    )
    if (JSON.stringify(kept) !== serialized) {
      setEntries(toEntries(value))
    }
  }, [serialized])

  const keyField = field.entryKey as LayoutField
  const valueField = field.entryValue as LayoutField

  // Only complete entries are part of the value; an entry still being filled in stays in the widget
  const update = (next: Entry[]) => {
    setEntries(next)
    onChange(
      Object.fromEntries(
        next.filter(entry => entry.key && entry.value).map(entry => [entry.key as string, entry.value])
      )
    )
  }

  const changeKey = (index: number, key: string | null) => {
    if (key && entries.some((entry, i) => i !== index && entry.key === key)) return
    update(entries.map((entry, i) => (i === index ? { ...entry, key } : entry)))
  }

  const changeValue = (index: number, entryValue: string) =>
    update(entries.map((entry, i) => (i === index ? { ...entry, value: entryValue } : entry)))

  return (
    <div className="space-y-3">
      {entries.map((entry, index) => (
        <div key={index} className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <WidgetFactory
              field={keyField}
              value={entry.key}
              onChange={key => changeKey(index, key as string | null)}
              disabled={disabled}
              formData={formData}
              itemData={itemData}
            />
          </div>
          <div className="w-48 flex-shrink-0">
            <WidgetFactory
              field={valueField}
              value={entry.value}
              onChange={entryValue => changeValue(index, String(entryValue ?? ''))}
              disabled={disabled}
              formData={formData}
              itemData={itemData}
            />
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={() => update(entries.filter((_, i) => i !== index))}
              aria-label="Remove entry"
              title="Remove"
              className="p-2 mt-1 hover:bg-surface-hover rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-text-tertiary hover:text-text-primary" />
            </button>
          )}
        </div>
      ))}
      {!disabled && (
        <button
          type="button"
          onClick={() => setEntries([...entries, { key: null, value: '' }])}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-dashed border-border-medium text-text-secondary hover:text-text-primary hover:border-primary transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      )}
      {error && <p className="text-sm text-error">{error}</p>}
    </div>
  )
}
