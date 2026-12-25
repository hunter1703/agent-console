'use client'

import { useState, useEffect, useId } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Loader2, ChevronRight } from 'lucide-react'
import { getFriendlyFieldLabel } from '@/lib/constants/apps'
import { springPresets, slideDown } from '@/lib/constants/animations'
import type { LayoutField, BuilderDefinition } from '@/lib/types/schema'
import { resolveConditionalFields } from '@/lib/utils/jsonSchemaConditions'
import { WidgetFactory } from './WidgetFactory'

interface DynamicSchemaWidgetProps {
  field: LayoutField
  value: Record<string, unknown> | null
  onChange: (value: Record<string, unknown> | null) => void
  error?: string
  disabled?: boolean
  formData: Record<string, unknown> // Parent form data for expression evaluation
  itemData?: Record<string, unknown> // Current collection item data for $item expressions
}

interface JsonSchemaPropDefinition {
  type?: string
  enum?: unknown[]
  default?: unknown
  description?: string
  title?: string
}

export function DynamicSchemaWidget({ 
  field, 
  value, 
  onChange, 
  error, 
  disabled,
  formData,
  itemData
}: DynamicSchemaWidgetProps) {
  const widgetUid = useId()
  const [isExpanded, setIsExpanded] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [nestedSchema, setNestedSchema] = useState<BuilderDefinition | null>(null)
  const [schemaError, setSchemaError] = useState<string | null>(null)

  const dynamicSchema = field.dynamicSchema

  // Helper to render a field from raw JSON Schema
  const renderSchemaField = (propName: string, propSchema: JsonSchemaPropDefinition, fieldValue: unknown, _isRequired: boolean) => {
    const handleChange = (newValue: unknown) => {
      const newData = { ...(value || {}), [propName]: newValue }
      onChange(newData)
    }

    // Determine widget type from JSON Schema type
    const schemaType = propSchema.type
    const hasEnum = propSchema.enum && propSchema.enum.length > 0

    if (hasEnum && propSchema.enum) {
      // Render as select dropdown
      return (
        <select
          value={typeof fieldValue === 'string' ? fieldValue : ''}
          onChange={(e) => handleChange(e.target.value || null)}
          disabled={disabled}
          className="w-full px-3 py-2 rounded-lg border-2 border-border-subtle bg-background text-text-primary focus:outline-none focus:border-primary disabled:opacity-50"
        >
          <option value="">Select...</option>
          {propSchema.enum.map((opt) => {
            const optValue = String(opt)
            return (
              <option key={optValue} value={optValue}>
                {optValue}
              </option>
            )
          })}
        </select>
      )
    }

    switch (schemaType) {
      case 'string':
        return (
          <input
            type="text"
            value={typeof fieldValue === 'string' ? fieldValue : ''}
            onChange={(e) => handleChange(e.target.value || null)}
            disabled={disabled}
            placeholder={typeof propSchema.default === 'string' ? propSchema.default : ''}
            className="w-full px-3 py-2 rounded-lg border-2 border-border-subtle bg-background text-text-primary focus:outline-none focus:border-primary disabled:opacity-50"
          />
        )
      
      case 'number':
      case 'integer':
        return (
          <input
            type="number"
            value={typeof fieldValue === 'number' || typeof fieldValue === 'string' ? fieldValue : ''}
            onChange={(e) => handleChange(e.target.value ? Number(e.target.value) : null)}
            disabled={disabled}
            placeholder={propSchema.default != null ? String(propSchema.default) : ''}
            className="w-full px-3 py-2 rounded-lg border-2 border-border-subtle bg-background text-text-primary focus:outline-none focus:border-primary disabled:opacity-50"
          />
        )
      
      case 'boolean':
        return (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fieldValue)}
              onChange={(e) => handleChange(e.target.checked)}
              disabled={disabled}
              className="w-5 h-5 rounded border-2 border-border-subtle"
            />
            <span className="text-sm text-text-secondary">
              {propSchema.description || 'Enable'}
            </span>
          </label>
        )
      
      case 'array':
        return (
          <textarea
            value={Array.isArray(fieldValue) ? fieldValue.join(', ') : ''}
            onChange={(e) => {
              const items = e.target.value.split(',').map(s => s.trim()).filter(Boolean)
              handleChange(items.length > 0 ? items : null)
            }}
            disabled={disabled}
            placeholder="Enter comma-separated values"
            rows={3}
            className="w-full px-3 py-2 rounded-lg border-2 border-border-subtle bg-background text-text-primary focus:outline-none focus:border-primary disabled:opacity-50 resize-none"
          />
        )
      
      case 'object':
        return (
          <textarea
            value={fieldValue ? JSON.stringify(fieldValue, null, 2) : ''}
            onChange={(e) => {
              try {
                const parsed = e.target.value ? JSON.parse(e.target.value) : null
                handleChange(parsed)
              } catch (err) {
                // Invalid JSON, don't update
              }
            }}
            disabled={disabled}
            placeholder="{}"
            rows={4}
            className="w-full px-3 py-2 rounded-lg border-2 border-border-subtle bg-background text-text-primary focus:outline-none focus:border-primary disabled:opacity-50 resize-none font-mono text-sm"
          />
        )
      
      default:
        return (
          <input
            type="text"
            value={typeof fieldValue === 'string' ? fieldValue : ''}
            onChange={(e) => handleChange(e.target.value || null)}
            disabled={disabled}
            className="w-full px-3 py-2 rounded-lg border-2 border-border-subtle bg-background text-text-primary focus:outline-none focus:border-primary disabled:opacity-50"
          />
        )
    }
  }

  const getByPath = (obj: Record<string, unknown> | undefined, path: string): unknown => {
    if (!obj || !path) return null
    return path.split('.').reduce<unknown>(
      (acc, part) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined),
      obj
    ) ?? null
  }

  // Evaluate expressions in the schema config
  // Supports: $item.field, $.field, $parent.field
  const evaluateExpression = (expr: unknown, currentItemData?: Record<string, unknown>): unknown => {
    if (typeof expr !== 'string') return expr
    
    // Check if it's an expression
    if (!expr.startsWith('$')) return expr

    try {
      if (expr.startsWith('$item.')) {
        // Reference to current collection item / sibling
        return getByPath(currentItemData, expr.substring(6))
      } else if (expr.startsWith('$parent.')) {
        // Reference to parent form data
        return getByPath(formData, expr.substring(8))
      } else if (expr.startsWith('$.')) {
        // Reference to root form data
        return getByPath(formData, expr.substring(2))
      }
    } catch (err) {
      console.error('Failed to evaluate expression:', expr, err)
    }

    return expr
  }

  // The request body as currently evaluated; a change in it (e.g. another app chosen) reloads the schema
  const evaluatedBodyKey = JSON.stringify(
    Object.entries(dynamicSchema?.body ?? {}).map(([key, val]) => [key, evaluateExpression(val, itemData)])
  )

  // Fetch nested schema
  useEffect(() => {
    if (!dynamicSchema) return

    const fetchSchema = async () => {
      setIsLoading(true)
      setSchemaError(null)

      try {
        // Build request body with evaluated expressions
        const body: Record<string, unknown> = {}
        
        if (dynamicSchema.body) {
          Object.entries(dynamicSchema.body).forEach(([key, val]) => {
            body[key] = evaluateExpression(val, itemData)
          })
        }

        console.log('[DynamicSchemaWidget] Evaluated body:', body)

        // Check if required fields are present (e.g., assetId should not be null/empty)
        if (body.assetId === null || body.assetId === undefined || body.assetId === '') {
          // Don't fetch schema if required parameters are missing
          console.log('[DynamicSchemaWidget] Skipping fetch - assetId is empty')
          setNestedSchema(null)
          setIsLoading(false)
          return
        }

        // Build URL (prepend backend URL if relative)
        let url = dynamicSchema.url
        if (url.startsWith('/')) {
          url = `${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'}${url}`
        }

        console.log('[DynamicSchemaWidget] Fetching schema:', { url, method: dynamicSchema.method || 'POST', body })

        // Fetch schema using POST /schemas endpoint
        const response = await fetch(url, {
          method: dynamicSchema.method || 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error('[DynamicSchemaWidget] Fetch failed:', response.status, errorText)
          throw new Error(`Failed to fetch schema: ${response.status} ${response.statusText}`)
        }

        const data = await response.json()
        console.log('[DynamicSchemaWidget] Schema fetched successfully:', data)
        
        // The POST /schemas endpoint can return a BuilderDefinition ({ schema, layout }) or raw JSON Schema
        const wrappedSchema: BuilderDefinition = (data?.schema && data?.layout)
          ? data
          : {
              schema: data,
              layout: {
                fields: {},
                presets: undefined,
                steps: undefined
              }
            }
        
        setNestedSchema(wrappedSchema)
      } catch (err) {
        console.error('[DynamicSchemaWidget] Error fetching nested schema:', err)
        setSchemaError(err instanceof Error ? err.message : 'Failed to load schema')
      } finally {
        setIsLoading(false)
      }
    }

    fetchSchema()
  }, [dynamicSchema, evaluatedBodyKey])

  return (
    <div className="dynamic-schema-widget space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          disabled={disabled}
          className="flex items-center gap-2 text-sm font-medium text-text-primary hover:text-primary transition-colors cursor-pointer"
        >
          <motion.div
            animate={{ rotate: isExpanded ? 90 : 0 }}
            transition={springPresets.snappy}
          >
            <ChevronRight className="w-4 h-4" />
          </motion.div>
          {getFriendlyFieldLabel(field.label)}
          {field.currentAccess === 'REQUIRED' && (
            <span className="text-error">*</span>
          )}
        </button>

        {isLoading && (
          <Loader2 className="w-4 h-4 text-text-tertiary animate-spin" />
        )}
      </div>

      {/* Description */}
      {field.description && (
        <p className="text-sm text-text-secondary">{field.description}</p>
      )}

      {/* Nested Form */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial="initial"
            animate="animate"
            exit="exit"
            variants={slideDown}
            transition={springPresets.gentle}
            className="pl-4 border-l-2 border-border-subtle"
          >
            {isLoading ? (
              <div className="p-6 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto mb-2" />
                <p className="text-sm text-text-secondary">Loading nested form...</p>
              </div>
            ) : schemaError ? (
              <div className="p-4 bg-error-light border border-error rounded-lg">
                <p className="text-sm text-error">{schemaError}</p>
              </div>
            ) : nestedSchema ? (() => {
              const conditions = resolveConditionalFields(nestedSchema.schema || {}, { ...formData, ...(value || {}) })
              const topLevelFields = Object.entries(nestedSchema.layout?.fields || {})
                .filter(([pointer]) => !pointer.slice(1).includes('/'))
                .sort(([, a], [, b]) => a.order - b.order)
              const schemaProperties = nestedSchema.schema?.properties
                ? Object.entries(nestedSchema.schema.properties)
                : []

              if (topLevelFields.length === 0 && schemaProperties.length === 0) {
                return null
              }

              return (
              <div className="p-4 bg-surface rounded-lg">
                {/* Render fields from layout if available, otherwise from JSON Schema */}
                {topLevelFields.length > 0 ? (
                      <div className="space-y-4">
                        {topLevelFields.map(([pointer, fieldDef]) => {
                          const fieldName = pointer.substring(1) // Remove leading "/"
                          const fieldValue = value?.[fieldName]

                          // A property of a condition is shown, and required, when the condition applies
                          if (conditions.conditional.has(fieldName) && !conditions.applicable.has(fieldName)) {
                            return null
                          }
                          const isRequired =
                            fieldDef.currentAccess === 'REQUIRED' || conditions.required.has(fieldName)

                          const dynamicLabelId = `dynamic-${widgetUid}-${fieldName}`
                          return (
                            <div key={pointer}>
                              <label
                                id={dynamicLabelId}
                                className="block text-sm font-medium text-text-primary mb-2"
                              >
                                {getFriendlyFieldLabel(fieldDef.label)}
                                {isRequired && <span className="text-error ml-1">*</span>}
                              </label>
                              <WidgetFactory
                                field={fieldDef}
                                value={fieldValue}
                                onChange={(newValue) => {
                                  const newData = { ...(value || {}), [fieldName]: newValue }
                                  onChange(newData)
                                }}
                                disabled={disabled || fieldDef.currentAccess === 'READ_ONLY'}
                                labelId={dynamicLabelId}
                                formData={formData}
                                allFields={nestedSchema.layout?.fields}
                                pointer={pointer}
                                itemData={itemData}
                              />
                            </div>
                          )
                        })}
                      </div>
                ) : (
                      // Render from raw JSON Schema properties
                      <div className="space-y-4">
                        {schemaProperties.map(([propName, rawPropSchema]) => {
                          const propSchema = (typeof rawPropSchema === 'object' && rawPropSchema !== null ? rawPropSchema : {}) as JsonSchemaPropDefinition
                          const fieldValue = value?.[propName]
                          const isRequired = nestedSchema.schema.required?.includes(propName) ?? false
                          
                          return (
                            <div key={propName}>
                              <label className="block text-sm font-medium text-text-primary mb-2">
                                {getFriendlyFieldLabel(
                                  propSchema.title ||
                                    propName.charAt(0).toUpperCase() +
                                      propName.slice(1).replace(/([A-Z])/g, ' $1')
                                )}
                                {isRequired && <span className="text-error ml-1">*</span>}
                              </label>
                              {propSchema.description && (
                                <p className="text-xs text-text-tertiary mb-2">{propSchema.description}</p>
                              )}
                              {renderSchemaField(propName, propSchema, fieldValue, isRequired)}
                            </div>
                          )
                        })}
                      </div>
                )}
              </div>
              )
            })() : null}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error Message */}
      {error && (
        <motion.p
          className="text-sm text-error"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {error}
        </motion.p>
      )}
    </div>
  )
}
