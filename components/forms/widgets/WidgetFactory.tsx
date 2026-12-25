'use client'

import type { LayoutField } from '@/lib/types/schema'
import { useAuthStore } from '@/lib/store/auth'
import { isAdminUser } from '@/lib/utils/roles'
import { TextWidget } from './TextWidget'
import { NumberWidget } from './NumberWidget'
import { SelectWidget } from './SelectWidget'
import { RadioWidget } from './RadioWidget'
import { SwitchWidget } from './SwitchWidget'
import { LookupWidget } from './LookupWidget'
import { DynamicSchemaWidget } from './DynamicSchemaWidget'
import { CollectionWidget } from './CollectionWidget'
import { MapWidget } from './MapWidget'
import { NestedObjectWidget } from './NestedObjectWidget'

interface WidgetFactoryProps {
  field: LayoutField
  value: unknown
  onChange: (value: unknown) => void
  error?: string
  disabled?: boolean
  labelId?: string
  formData?: Record<string, unknown> // For dynamic schema expression evaluation
  allFields?: Record<string, LayoutField> // All fields from layout for collection nested fields
  pointer?: string // JSON pointer to this field
  itemData?: Record<string, unknown> // Current collection item data for $item expressions
}

export function WidgetFactory({ 
  field, 
  value, 
  onChange, 
  error, 
  disabled, 
  labelId,
  formData = {},
  allFields = {},
  pointer = '',
  itemData
}: WidgetFactoryProps) {
  const user = useAuthStore((state) => state.user)
  const roleIds = useAuthStore((state) => state.roleIds)
  const isAdmin = isAdminUser(roleIds, user)

  // Handle collection fields
  if (field.collection) {
    // If it's a multi-select lookup, don't use CollectionWidget, let LookupWidget handle it directly
    const isMultiSelectLookup = field.widget === 'LOOKUP' && field.lookup?.multiSelect;
    
    if (!isMultiSelectLookup) {
      return (
        <CollectionWidget
          field={field}
          value={Array.isArray(value) || (value && typeof value === 'object') ? (value as unknown[]) : null}
          onChange={onChange as (val: unknown[] | null) => void}
          error={error}
          disabled={disabled}
          allFields={allFields}
          formData={formData}
          parentPointer={pointer}
        />
      )
    }
  }

  // Handle nested objects (no widget, not a collection)
  if (!field.widget) {
    // Check if this might be a leaf field that's missing a widget annotation
    // If we have no nested fields, default to TEXT widget
    const hasNestedFields = Object.keys(allFields).some(p => 
      p.startsWith(pointer + '/') && p !== pointer
    )
    
    if (!hasNestedFields) {
      // Treat as TEXT field
      return (
        <TextWidget
          field={{ ...field, widget: 'TEXT' }}
          value={typeof value === 'string' ? value : value == null ? '' : String(value)}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      )
    }
    
    return (
      <NestedObjectWidget
        field={field}
        value={value && typeof value === 'object' ? (value as Record<string, unknown>) : null}
        onChange={onChange as (val: Record<string, unknown> | null) => void}
        error={error}
        disabled={disabled}
        allFields={allFields}
        formData={formData}
        parentPointer={pointer}
      />
    )
  }

  switch (field.widget) {
    case 'TEXT':
    case 'TEXTAREA':
      return (
        <TextWidget
          field={field}
          value={typeof value === 'string' ? value : value == null ? '' : String(value)}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      )

    case 'NUMBER':
      return (
        <NumberWidget
          field={field}
          value={typeof value === 'number' ? value : null}
          onChange={onChange as (val: number | null) => void}
          error={error}
          disabled={disabled}
        />
      )

    case 'SELECT':
      return (
        <SelectWidget
          field={field}
          value={typeof value === 'string' ? value : ''}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      )

    case 'RADIO':
      return (
        <RadioWidget
          field={field}
          value={typeof value === 'string' ? value : ''}
          onChange={onChange}
          error={error}
          disabled={disabled}
          labelId={labelId}
        />
      )

    case 'SWITCH':
      return (
        <SwitchWidget
          field={field}
          value={Boolean(value)}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      )

    case 'LOOKUP':
      return (
        <LookupWidget
          field={field}
          value={typeof value === 'string' || Array.isArray(value) ? (value as string | string[]) : null}
          onChange={onChange as (val: string | string[] | null) => void}
          error={error}
          disabled={disabled}
          formData={formData}
          itemData={itemData}
        />
      )

    case 'MAP':
      return (
        <MapWidget
          field={field}
          value={value && typeof value === 'object' ? (value as Record<string, string>) : null}
          onChange={onChange as (val: Record<string, string>) => void}
          error={error}
          disabled={disabled}
          formData={formData}
          itemData={itemData}
        />
      )

    case 'DYNAMIC_SCHEMA':
      return (
        <DynamicSchemaWidget
          field={field}
          value={value && typeof value === 'object' ? (value as Record<string, unknown>) : null}
          onChange={onChange as (val: Record<string, unknown> | null) => void}
          error={error}
          disabled={disabled}
          formData={formData}
          itemData={itemData}
        />
      )

    default:
      if (isAdmin) {
        return (
          <div className="text-text-tertiary text-sm">
            Unknown widget type: {field.widget}
          </div>
        )
      }

      return (
        <TextWidget
          field={{ ...field, widget: 'TEXT' }}
          value={typeof value === 'string' ? value : value == null ? '' : String(value)}
          onChange={onChange}
          error={error}
          disabled={disabled}
        />
      )
  }
}
