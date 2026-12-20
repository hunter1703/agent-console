/**
 * App Branding & Friendly Copy Mapping
 *
 * Single source of truth for turning technical connector identifiers and
 * schema labels into plain-English names, logos, and prompts.
 */

export type AppLogoId =
  | 'gcalendar'
  | 'gmail'
  | 'gdrive'
  | 'gsheets'
  | 'gdocs'
  | 'brave'
  | 'github'
  | 'slack'
  | 'notion'
  | 'linear'
  | 'instagram'
  | 'whatsapp'
  | 'youtube'
  | 'zoom'
  | 'stripe'
  | 'supabase'
  | 'figma'
  | 'canva'
  | 'hubspot'
  | 'jira'
  | 'airtable'
  | 'outlook'
  | 'teams'
  | 'mcp'
  | 'default'

export interface FriendlyAppInfo {
  id: string
  name: string
  logoId: AppLogoId
  badgeClass: string
}

interface AppCatalogEntry {
  name: string
  logoId: AppLogoId
  badgeClass: string
}

const APP_CATALOG: Record<string, AppCatalogEntry> = {
  gcalendar: {
    name: 'Google Calendar',
    logoId: 'gcalendar',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  google_calendar: {
    name: 'Google Calendar',
    logoId: 'gcalendar',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  googlecalendar: {
    name: 'Google Calendar',
    logoId: 'gcalendar',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  gmail: {
    name: 'Gmail',
    logoId: 'gmail',
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-300',
  },
  google_mail: {
    name: 'Gmail',
    logoId: 'gmail',
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-300',
  },
  gdrive: {
    name: 'Google Drive',
    logoId: 'gdrive',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  google_drive: {
    name: 'Google Drive',
    logoId: 'gdrive',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  gsheets: {
    name: 'Google Sheets',
    logoId: 'gsheets',
    badgeClass: 'bg-green-500/15 text-green-700 dark:text-green-300',
  },
  google_sheets: {
    name: 'Google Sheets',
    logoId: 'gsheets',
    badgeClass: 'bg-green-500/15 text-green-700 dark:text-green-300',
  },
  gdocs: {
    name: 'Google Docs',
    logoId: 'gdocs',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  google_docs: {
    name: 'Google Docs',
    logoId: 'gdocs',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  brave: {
    name: 'Brave Search',
    logoId: 'brave',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  brave_search: {
    name: 'Brave Search',
    logoId: 'brave',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  brave_web_search: {
    name: 'Brave Search',
    logoId: 'brave',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  github: {
    name: 'GitHub',
    logoId: 'github',
    badgeClass: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300',
  },
  slack: {
    name: 'Slack',
    logoId: 'slack',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  },
  notion: {
    name: 'Notion',
    logoId: 'notion',
    badgeClass: 'bg-zinc-500/15 text-zinc-800 dark:text-zinc-200',
  },
  linear: {
    name: 'Linear',
    logoId: 'linear',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  instagram: {
    name: 'Instagram',
    logoId: 'instagram',
    badgeClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
  },
  whatsapp: {
    name: 'WhatsApp',
    logoId: 'whatsapp',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  youtube: {
    name: 'YouTube',
    logoId: 'youtube',
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-300',
  },
  zoom: {
    name: 'Zoom',
    logoId: 'zoom',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  stripe: {
    name: 'Stripe',
    logoId: 'stripe',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
  supabase: {
    name: 'Supabase',
    logoId: 'supabase',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  figma: {
    name: 'Figma',
    logoId: 'figma',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  canva: {
    name: 'Canva',
    logoId: 'canva',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  },
  hubspot: {
    name: 'HubSpot',
    logoId: 'hubspot',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  },
  jira: {
    name: 'Jira',
    logoId: 'jira',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  airtable: {
    name: 'Airtable',
    logoId: 'airtable',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  outlook: {
    name: 'Outlook',
    logoId: 'outlook',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  teams: {
    name: 'Microsoft Teams',
    logoId: 'teams',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  mcp: {
    name: 'Custom App',
    logoId: 'mcp',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary',
  },
}

const AUTH_TYPE_LABELS: Record<string, string> = {
  oauth: 'Sign in with your account',
  oauth2: 'Sign in with your account',
  google_oauth: 'Sign in with Google',
  api_key: 'API key',
  apikey: 'API key',
  bearer: 'Access token',
  bearer_token: 'Access token',
  token: 'Access token',
  basic: 'Username and password',
  basic_auth: 'Username and password',
  none: 'No sign-in needed',
  no_auth: 'No sign-in needed',
  custom: 'Custom sign-in',
}

const ASSET_PLACEHOLDERS: Record<string, string> = {
  connectorapp: 'Choose an app...',
  connectorauthtype: 'Choose how to sign in...',
  agent: 'Choose an assistant...',
  model: 'Choose an AI model...',
  connection: 'Choose a connected app...',
}

function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
}

function toTitleCase(raw: string): string {
  return raw
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase())
}

const FIELD_LABELS: Record<string, string> = {
  auth_type: 'How to sign in',
  authtype: 'How to sign in',
  connectorauthtype: 'How to sign in',
  inputs: 'Details',
}

const SORTED_CATALOG_KEYS = Object.keys(APP_CATALOG).sort((a, b) => b.length - a.length)

function findCatalogMatch(normalizedCandidate: string): AppCatalogEntry | undefined {
  if (!normalizedCandidate) return undefined
  if (APP_CATALOG[normalizedCandidate]) {
    return APP_CATALOG[normalizedCandidate]
  }
  const tokens = normalizedCandidate.split('_').filter(Boolean)
  for (const key of SORTED_CATALOG_KEYS) {
    if (key === 'mcp') continue
    if (normalizedCandidate.includes(key) && (key.includes('_') || tokens.includes(key))) {
      return APP_CATALOG[key]
    }
  }
  return undefined
}

/**
 * Resolves a technical app ID or name (e.g. `gcalendar`, `gmail`, `brave`)
 * into a friendly display name and brand logo metadata.
 */
export function getFriendlyAppInfo(idOrName: string, fallbackName?: string): FriendlyAppInfo {
  const normalizedId = normalizeKey(idOrName)
  const normalizedFallback = fallbackName ? normalizeKey(fallbackName) : ''
  const match = findCatalogMatch(normalizedId) || findCatalogMatch(normalizedFallback)

  if (match) {
    return {
      id: idOrName,
      name: match.name,
      logoId: match.logoId,
      badgeClass: match.badgeClass,
    }
  }

  const rawDisplay = fallbackName && fallbackName !== idOrName ? fallbackName : toTitleCase(idOrName)
  return {
    id: idOrName,
    name: rawDisplay || 'App',
    logoId: 'default',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:bg-primary/15 dark:text-primary',
  }
}

/**
 * Turns technical form field labels like "Auth Type" and "Inputs" into plain English.
 */
export function getFriendlyFieldLabel(label?: string): string {
  if (!label) return ''
  const normalized = normalizeKey(label)
  if (FIELD_LABELS[normalized]) {
    return FIELD_LABELS[normalized]
  }
  const compact = normalized.replace(/_/g, '')
  if (FIELD_LABELS[compact]) {
    return FIELD_LABELS[compact]
  }
  return label
}

/**
 * Turns a technical auth-type key into plain English.
 */
export function getFriendlyAuthTypeLabel(idOrName: string, fallbackName?: string): string {
  const normalizedId = normalizeKey(idOrName)
  if (AUTH_TYPE_LABELS[normalizedId]) {
    return AUTH_TYPE_LABELS[normalizedId]
  }
  if (fallbackName) {
    const normalizedFallback = normalizeKey(fallbackName)
    if (AUTH_TYPE_LABELS[normalizedFallback]) {
      return AUTH_TYPE_LABELS[normalizedFallback]
    }
    if (!/[_-]/.test(fallbackName) && fallbackName !== fallbackName.toUpperCase()) {
      return fallbackName
    }
  }
  return toTitleCase(fallbackName || idOrName)
}

/**
 * Returns a plain-English placeholder for lookup dropdowns.
 */
export function getLookupPlaceholder(assetType: string, fieldLabel?: string): string {
  const key = normalizeKey(assetType).replace(/_/g, '')
  if (ASSET_PLACEHOLDERS[key]) {
    return ASSET_PLACEHOLDERS[key]
  }
  if (fieldLabel) {
    const labelKey = normalizeKey(fieldLabel).replace(/_/g, '')
    if (ASSET_PLACEHOLDERS[labelKey]) {
      return ASSET_PLACEHOLDERS[labelKey]
    }
  }
  return `Choose ${toTitleCase(assetType).toLowerCase()}...`
}

/**
 * Returns a plain-English placeholder for select dropdowns.
 */
export function getSelectPlaceholder(fieldLabel?: string): string {
  if (!fieldLabel) return 'Choose an option...'
  const compact = normalizeKey(fieldLabel).replace(/_/g, '')
  if (ASSET_PLACEHOLDERS[compact]) {
    return ASSET_PLACEHOLDERS[compact]
  }
  return `Choose ${fieldLabel.toLowerCase()}...`
}

/**
 * Checks whether a lookup asset type represents an external app.
 */
export function isConnectorAppAsset(assetType?: string): boolean {
  if (!assetType) return false
  return normalizeKey(assetType).replace(/_/g, '') === 'connectorapp'
}

/**
 * Checks whether a lookup asset type represents an auth method.
 */
export function isConnectorAuthTypeAsset(assetType?: string): boolean {
  if (!assetType) return false
  return normalizeKey(assetType).replace(/_/g, '') === 'connectorauthtype'
}
