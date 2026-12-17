'use client'

import {
  Calendar,
  Camera,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  Hash,
  Layers,
  Mail,
  MessageCircle,
  Palette,
  PenTool,
  Play,
  Plug,
  Search,
  Sparkles,
  Table,
  Users,
  Video,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { getFriendlyAppInfo, type AppLogoId } from '@/lib/constants/apps'

interface AppLogoProps {
  appId: string
  fallbackName?: string
  size?: 'sm' | 'md'
  className?: string
}

const LOGO_ICONS: Record<AppLogoId, typeof Plug> = {
  gcalendar: Calendar,
  gmail: Mail,
  gdrive: FolderOpen,
  gsheets: FileSpreadsheet,
  gdocs: FileText,
  brave: Search,
  github: GitBranch,
  slack: Hash,
  notion: FileText,
  linear: Layers,
  instagram: Camera,
  whatsapp: MessageCircle,
  youtube: Play,
  zoom: Video,
  stripe: CreditCard,
  supabase: Database,
  figma: PenTool,
  canva: Palette,
  hubspot: Sparkles,
  jira: Layers,
  airtable: Table,
  outlook: Mail,
  teams: Users,
  mcp: Globe,
  default: Plug,
}

/**
 * Displays a consistent colored icon badge for an integrated app.
 */
export function AppLogo({ appId, fallbackName, size = 'sm', className }: AppLogoProps) {
  const info = getFriendlyAppInfo(appId, fallbackName)
  const Icon = LOGO_ICONS[info.logoId] ?? Plug
  const dimensions = size === 'md' ? 'w-9 h-9 rounded-xl' : 'w-6 h-6 rounded-md'
  const iconSize = size === 'md' ? 18 : 14

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center flex-shrink-0',
        dimensions,
        info.badgeClass,
        className
      )}
      aria-hidden="true"
    >
      <Icon size={iconSize} />
    </span>
  )
}
