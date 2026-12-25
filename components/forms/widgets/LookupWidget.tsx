'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, X, Loader2, Check, RefreshCw } from 'lucide-react'
import { springPresets, slideDown } from '@/lib/constants/animations'
import { apiClient } from '@/lib/api/client'
import { AppLogo } from '@/components/common/AppLogo'
import {
  getFriendlyAppInfo,
  getFriendlyAuthTypeLabel,
  getLookupPlaceholder,
  isConnectorAppAsset,
  isConnectorAuthTypeAsset,
} from '@/lib/constants/apps'
import type { LayoutField } from '@/lib/types/schema'

interface LookupWidgetProps {
  field: LayoutField
  value: string | string[] | null
  onChange: (value: string | string[] | null) => void
  error?: string
  disabled?: boolean
  formData?: Record<string, unknown>
  itemData?: Record<string, unknown>
}

interface LookupOption {
  id: string
  name: string
  description?: string
}

interface CatalogListResponse {
  items?: Array<{
    id: string
    name?: string
    description?: string
  }>
}

interface CatalogItemResponse {
  id: string
  name?: string
  description?: string
}

export function LookupWidget({ 
  field, 
  value, 
  onChange, 
  error, 
  disabled,
  formData,
  itemData 
}: LookupWidgetProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [options, setOptions] = useState<LookupOption[]>([])
  const [selectedOptions, setSelectedOptions] = useState<LookupOption[]>([])
  const containerRef = useRef<HTMLDivElement>(null)
  const justSelectedRef = useRef(false) // Track if we just made a selection

  const assetType = field.lookup?.assetType || 'Agent'
  const isMultiple = field.lookup?.multiSelect || false
  const isAppLookup = isConnectorAppAsset(assetType)
  const isAuthTypeLookup = isConnectorAuthTypeAsset(assetType)

  const formatOptionLabel = (option: LookupOption) => {
    if (isAppLookup) {
      return getFriendlyAppInfo(option.id, option.name).name
    }
    if (isAuthTypeLookup) {
      return getFriendlyAuthTypeLabel(option.id, option.name)
    }
    return option.name
  }

  const getByPath = (obj: Record<string, unknown> | undefined, path: string): unknown => {
    if (!obj || !path) return null
    return path.split('.').reduce<unknown>(
      (acc, part) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined),
      obj
    ) ?? null
  }

  const evaluateExpression = (expr: unknown): unknown => {
    if (typeof expr !== 'string') return expr
    if (!expr.startsWith('$')) return expr
    try {
      if (expr.startsWith('$item.')) {
        // Sibling in the current collection item / object
        return getByPath(itemData, expr.substring(6))
      } else if (expr.startsWith('$parent.')) {
        // Immediate parent / enclosing entity
        return getByPath(formData, expr.substring(8))
      } else if (expr.startsWith('$.')) {
        // Root entity being edited
        return getByPath(formData, expr.substring(2))
      }
    } catch (err) {
      console.error('Failed to evaluate lookup expression:', expr, err)
    }
    return expr
  }

  const resolveLookupOptions = (): Record<string, string> | undefined => {
    if (!field.lookup?.options) return undefined
    const resolved: Record<string, string> = {}
    for (const [key, expr] of Object.entries(field.lookup.options)) {
      const val = evaluateExpression(expr)
      if (val !== null && val !== undefined && val !== '') {
        resolved[key] = String(val)
      }
    }
    return Object.keys(resolved).length > 0 ? resolved : undefined
  }

  const optionsKey = JSON.stringify(resolveLookupOptions() || {})

  // Reset loaded options whenever dependent lookup options change
  useEffect(() => {
    setOptions([])
  }, [optionsKey])

  // Load initial selected options
  useEffect(() => {
    // If we just made a selection locally, don't fetch from API
    if (justSelectedRef.current) {
      justSelectedRef.current = false
      return
    }

    if (!value) {
      setSelectedOptions([])
      return
    }

    const ids = Array.isArray(value) ? value : [value]
    
    const fetchSelected = async () => {
      try {
        const resolvedOptions = resolveLookupOptions()
        const queryParams = resolvedOptions ? '?' + new URLSearchParams(resolvedOptions).toString() : ''
        const responses = await Promise.all(
          ids.map(id => 
            apiClient.get<CatalogItemResponse>(`/v1/catalog/${assetType}/${id}${queryParams}`)
              .catch(() => null)
          )
        )
        
        const validOptions = responses
          .filter((item): item is CatalogItemResponse => Boolean(item))
          .map((item) => ({
            id: item.id,
            name: item.name || item.id,
            description: item.description,
          }))
        
        setSelectedOptions(validOptions)
      } catch (err) {
        console.error('Failed to load selected options:', err)
      }
    }

    fetchSelected()
  }, [value, assetType, optionsKey])

  // Load all options on focus
  const loadOptions = async () => {
    if (options.length > 0) return // Already loaded

    setIsLoading(true)

    try {
      const resolvedOptions = resolveLookupOptions()
      const data = await apiClient.post<CatalogListResponse>(
        `/v1/catalog/list`,
        {
          assetType: assetType,
          options: resolvedOptions,
          limit: 100,
        }
      )
      
      const items = data.items || []
      
      setOptions(
        items.map((item) => ({
          id: item.id,
          name: item.name || item.id,
          description: item.description,
        }))
      )
    } catch (err) {
      console.error('Load options error:', err)
      setOptions([])
    } finally {
      setIsLoading(false)
    }
  }

  // Drop what is kept for this lookup, then list again
  const handleRefresh = async () => {
    const refreshKey = field.lookup?.refreshKey
    if (!refreshKey) return
    const separator = refreshKey.indexOf(':')
    const cacheName = refreshKey.substring(0, separator)
    const key = evaluateExpression(refreshKey.substring(separator + 1))
    if (!key) return

    setIsLoading(true)
    try {
      await apiClient.post(`/v1/refresh?key=${encodeURIComponent(`${cacheName}:${key}`)}`, {})
    } catch (err) {
      console.error('Refresh error:', err)
    }
    setOptions([])
    setIsLoading(false)
    if (isOpen) {
      loadOptions()
    }
  }

  // Handle dropdown open
  const handleFocus = () => {
    if (!disabled) {
      setIsOpen(true)
      loadOptions()
    }
  }

  // Handle option selection
  const handleSelect = (option: LookupOption) => {
    justSelectedRef.current = true // Mark that we just made a selection
    
    if (isMultiple) {
      const isAlreadySelected = selectedOptions.some(o => o.id === option.id)
      
      if (isAlreadySelected) {
        const newSelected = selectedOptions.filter(o => o.id !== option.id)
        setSelectedOptions(newSelected)
        onChange(newSelected.map(o => o.id))
      } else {
        const newSelected = [...selectedOptions, option]
        setSelectedOptions(newSelected)
        onChange(newSelected.map(o => o.id))
      }
    } else {
      setSelectedOptions([option])
      onChange(option.id)
      setIsOpen(false)
    }
  }

  // Handle chip removal
  const handleRemove = (optionId: string) => {
    justSelectedRef.current = true // Mark that we just made a change
    
    const newSelected = selectedOptions.filter(o => o.id !== optionId)
    setSelectedOptions(newSelected)
    
    if (isMultiple) {
      onChange(newSelected.map(o => o.id))
    } else {
      onChange(null)
    }
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const isSelected = (optionId: string) => selectedOptions.some(o => o.id === optionId)

  return (
    <div ref={containerRef} className="lookup-widget">
      {/* Dropdown Trigger */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <div
            onClick={() => !disabled && handleFocus()}
            className={`
              flex-1 px-3 py-2 rounded-lg border-2 text-left
              bg-background text-text-primary min-h-[44px]
              focus-within:border-primary
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              transition-colors flex items-center justify-between gap-2
              ${error ? 'border-error' : 'border-border-subtle hover:border-border-medium'}
            `}
          >
            <div className="flex flex-wrap gap-2 flex-1 items-center">
              {selectedOptions.length === 0 ? (
                <span className="text-text-tertiary">
                  {getLookupPlaceholder(assetType, field.label)}
                </span>
              ) : isMultiple ? (
                selectedOptions.map(option => (
                  <motion.div
                    key={option.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-hover border border-border-medium text-text-primary text-sm font-medium shadow-sm"
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    transition={springPresets.snappy}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isAppLookup && <AppLogo appId={option.id} fallbackName={option.name} size="sm" />}
                    <span>{formatOptionLabel(option)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${formatOptionLabel(option)}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleRemove(option.id)
                      }}
                      disabled={disabled}
                      className="hover:bg-border-medium rounded-full p-0.5 transition-colors focus:outline-none"
                    >
                      <X className="w-3.5 h-3.5 text-text-secondary hover:text-text-primary" />
                    </button>
                  </motion.div>
                ))
              ) : (
                <span className="inline-flex items-center gap-2">
                  {isAppLookup && (
                    <AppLogo
                      appId={selectedOptions[0].id}
                      fallbackName={selectedOptions[0].name}
                      size="sm"
                    />
                  )}
                  <span>{formatOptionLabel(selectedOptions[0])}</span>
                </span>
              )}
            </div>
            
            <ChevronDown className={`w-4 h-4 text-text-tertiary transition-transform flex-shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
          </div>

          {/* Clear button (only for single select with value) - outside main button */}
          {!isMultiple && selectedOptions.length > 0 && !disabled && (
            <button
              type="button"
              aria-label="Clear selection"
              onClick={(e) => {
                e.stopPropagation()
                handleRemove(selectedOptions[0].id)
              }}
              className="p-2 hover:bg-surface-hover rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-text-tertiary hover:text-text-primary" />
            </button>
          )}
        </div>

        {/* Dropdown */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              className="absolute z-50 w-full mt-2 bg-surface border border-border-medium rounded-lg shadow-lg overflow-hidden"
              initial="initial"
              animate="animate"
              exit="exit"
              variants={slideDown}
              transition={springPresets.snappy}
            >
              {isLoading ? (
                <div className="p-4 text-center text-text-secondary">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                  <p className="text-sm">Loading...</p>
                </div>
              ) : options.length === 0 ? (
                <div className="p-4 text-center text-text-secondary">
                  <p className="text-sm">No options available</p>
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto">
                  {/* An option list the backend builds from a remote source is kept for a while,
                      so it offers to drop what is kept and list again. */}
                  {field.lookup?.refreshKey && (
                    <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-surface-hover/40">
                      <span className="text-xs text-text-tertiary">Refresh</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRefresh()
                        }}
                        title="Refresh the list"
                        aria-label="Refresh the list"
                        className="p-1.5 rounded-md hover:bg-surface-hover transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-text-tertiary hover:text-text-primary ${isLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  )}

                  {/* Options list */}
                  {options.map(option => {
                    const selected = isSelected(option.id)
                    
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleSelect(option)}
                        className={`
                          w-full p-3 text-left hover:bg-surface-hover
                          transition-colors flex items-start gap-3
                          ${selected ? 'bg-primary-light' : ''}
                        `}
                      >
                        {/* Checkbox for multiple selection */}
                        {isMultiple && (
                          <div className={`
                            w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5
                            ${selected ? 'bg-primary border-primary' : 'border-border-medium'}
                          `}>
                            {selected && <Check className="w-3 h-3 text-text-inverse" />}
                          </div>
                        )}
                        
                        {isAppLookup && (
                          <AppLogo appId={option.id} fallbackName={option.name} size="sm" />
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-text-primary">
                            {formatOptionLabel(option)}
                          </div>
                          {option.description && (
                            <div className="text-sm text-text-secondary truncate">
                              {option.description}
                            </div>
                          )}
                        </div>
                        
                        {/* Check icon for single select */}
                        {!isMultiple && selected && (
                          <Check className="w-5 h-5 text-primary flex-shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
