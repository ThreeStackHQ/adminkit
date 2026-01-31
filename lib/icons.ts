// Shared icon resolver utility for projects, epics, and tasks.
// Uses Google Material Symbols (already loaded via CSS).
// All functions are pure — no side effects.

export interface IconConfig {
  icon: string
  color: string
}

// ─── Project Icons ────────────────────────────────────────────────────────────

const PROJECT_ICON_MAP: Record<string, IconConfig> = {
  'codevier-ops-hub': { icon: 'dashboard', color: 'text-blue-400' },
  'schedular': { icon: 'calendar_month', color: 'text-green-400' },
  'playlistvault': { icon: 'library_music', color: 'text-purple-400' },
  'solvematiq-website': { icon: 'language', color: 'text-pink-400' },
  'ai-hub': { icon: 'psychology', color: 'text-cyan-400' },
  'codevier-business': { icon: 'business', color: 'text-orange-400' },
  'trainertime': { icon: 'fitness_center', color: 'text-teal-400' },
  'agentnexus': { icon: 'smart_toy', color: 'text-yellow-400' },
  'quint': { icon: 'robot_2', color: 'text-indigo-400' },
  'quintcoder': { icon: 'terminal', color: 'text-emerald-400' },
}

const DEFAULT_PROJECT_ICON: IconConfig = { icon: 'folder_special', color: 'text-slate-400' }

/** Resolve an icon for a project by slug. If dbIcon is set (from DB), use that instead. */
export function getProjectIcon(slug: string, dbIcon?: string | null): IconConfig {
  if (dbIcon) {
    // DB icon overrides the keyword map; use a neutral blue color
    return { icon: dbIcon, color: 'text-blue-400' }
  }
  return PROJECT_ICON_MAP[slug] || DEFAULT_PROJECT_ICON
}

// ─── Project Status Icons ─────────────────────────────────────────────────────

export interface StatusIconConfig {
  emoji: string
  icon: string
  color: string
}

const PROJECT_STATUS_MAP: Record<string, StatusIconConfig> = {
  active: { emoji: '🟢', icon: 'check_circle', color: 'text-green-400' },
  provisioning: { emoji: '🔄', icon: 'sync', color: 'text-blue-400' },
  draft: { emoji: '📝', icon: 'edit_note', color: 'text-slate-400' },
  archived: { emoji: '📦', icon: 'inventory_2', color: 'text-gray-400' },
  failed: { emoji: '❌', icon: 'error', color: 'text-red-400' },
}

const DEFAULT_STATUS_ICON: StatusIconConfig = { emoji: '⚪', icon: 'circle', color: 'text-slate-400' }

/** Resolve a status indicator for a project. */
export function getProjectStatusIcon(status: string): StatusIconConfig {
  return PROJECT_STATUS_MAP[status] || DEFAULT_STATUS_ICON
}

// ─── Epic Icons ───────────────────────────────────────────────────────────────

interface EpicKeywordRule {
  keywords: string[]
  icon: string
  color: string
  bgColor: string
  borderColor: string
}

const EPIC_KEYWORD_RULES: EpicKeywordRule[] = [
  { keywords: ['api', 'backend'], icon: 'api', color: 'text-orange-400', bgColor: 'bg-orange-500/10', borderColor: 'border-orange-500/20' },
  { keywords: ['ui', 'design', 'frontend', 'component'], icon: 'palette', color: 'text-pink-400', bgColor: 'bg-pink-500/10', borderColor: 'border-pink-500/20' },
  { keywords: ['auth', 'security', 'login'], icon: 'shield', color: 'text-red-400', bgColor: 'bg-red-500/10', borderColor: 'border-red-500/20' },
  { keywords: ['database', 'migration', 'schema'], icon: 'storage', color: 'text-amber-400', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/20' },
  { keywords: ['test', 'qa'], icon: 'bug_report', color: 'text-green-400', bgColor: 'bg-green-500/10', borderColor: 'border-green-500/20' },
  { keywords: ['deploy', 'infra', 'ci/cd', 'devops'], icon: 'cloud_upload', color: 'text-cyan-400', bgColor: 'bg-cyan-500/10', borderColor: 'border-cyan-500/20' },
  { keywords: ['report', 'analytics', 'dashboard'], icon: 'analytics', color: 'text-blue-400', bgColor: 'bg-blue-500/10', borderColor: 'border-blue-500/20' },
  { keywords: ['notification', 'email', 'message'], icon: 'notifications', color: 'text-purple-400', bgColor: 'bg-purple-500/10', borderColor: 'border-purple-500/20' },
  { keywords: ['integration', 'sync', 'webhook'], icon: 'sync_alt', color: 'text-teal-400', bgColor: 'bg-teal-500/10', borderColor: 'border-teal-500/20' },
  { keywords: ['performance', 'optim'], icon: 'speed', color: 'text-yellow-400', bgColor: 'bg-yellow-500/10', borderColor: 'border-yellow-500/20' },
]

const DEFAULT_EPIC_ICON = {
  icon: 'rocket_launch',
  color: 'text-purple-400',
  bgColor: 'bg-purple-500/10',
  borderColor: 'border-purple-500/20',
}

export interface EpicIconConfig {
  icon: string
  color: string
  bgColor: string
  borderColor: string
}

/** Resolve an icon for an epic by matching keywords in its title. If dbIcon is set (from DB), use that instead. */
export function getEpicIcon(title: string, dbIcon?: string | null): EpicIconConfig {
  if (dbIcon) {
    return {
      icon: dbIcon,
      color: 'text-purple-400',
      bgColor: 'bg-purple-500/10',
      borderColor: 'border-purple-500/20',
    }
  }
  const lower = title.toLowerCase()
  for (const rule of EPIC_KEYWORD_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule
    }
  }
  return DEFAULT_EPIC_ICON
}

// ─── Task Priority Icons ──────────────────────────────────────────────────────

export interface TaskPriorityIconConfig {
  icon: string
  color: string
  animate?: boolean
}

const TASK_PRIORITY_MAP: Record<string, TaskPriorityIconConfig> = {
  critical: { icon: 'local_fire_department', color: 'text-red-400', animate: true },
  high: { icon: 'arrow_upward', color: 'text-orange-400' },
  medium: { icon: 'remove', color: 'text-yellow-400' },
  low: { icon: 'arrow_downward', color: 'text-slate-400' },
}

const DEFAULT_PRIORITY_ICON: TaskPriorityIconConfig = { icon: 'remove', color: 'text-slate-400' }

/** Resolve a priority icon for a task. */
export function getTaskPriorityIcon(priority: string): TaskPriorityIconConfig {
  return TASK_PRIORITY_MAP[priority] || DEFAULT_PRIORITY_ICON
}

// ─── Task Type Icons ──────────────────────────────────────────────────────────

interface TaskTypeKeywordRule {
  keywords: string[]
  icon: string
  color: string
}

const TASK_TYPE_RULES: TaskTypeKeywordRule[] = [
  { keywords: ['bug', 'fix'], icon: 'bug_report', color: 'text-red-400' },
  { keywords: ['refactor'], icon: 'build', color: 'text-amber-400' },
  { keywords: ['test'], icon: 'science', color: 'text-green-400' },
  { keywords: ['docs', 'document'], icon: 'description', color: 'text-blue-400' },
]

export interface TaskIconConfig {
  icon: string
  color: string
}

/**
 * Resolve an icon for a task based on priority, title keywords, and code/non-code type.
 * Returns the type icon (what the task is about). If dbIcon is set (from DB), use that instead.
 */
export function getTaskTypeIcon(title: string, isCodeTask: boolean, dbIcon?: string | null): TaskIconConfig {
  if (dbIcon) {
    return { icon: dbIcon, color: 'text-blue-400' }
  }
  const lower = title.toLowerCase()
  for (const rule of TASK_TYPE_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return { icon: rule.icon, color: rule.color }
    }
  }
  return isCodeTask
    ? { icon: 'code', color: 'text-blue-400' }
    : { icon: 'task', color: 'text-purple-400' }
}

// ─── Dashboard Priority Emoji (for TaskBoard component) ──────────────────────

const PRIORITY_EMOJI: Record<string, string> = {
  critical: '🔥',
  high: '🔶',
  medium: '🟡',
  low: '⚪',
}

/** Get a simple emoji for a priority level (used in compact views). */
export function getPriorityEmoji(priority: string): string {
  return PRIORITY_EMOJI[priority] || '⚪'
}
