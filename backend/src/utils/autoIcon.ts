/**
 * Auto-assign icons based on task/epic title and properties.
 * CV-T6: Gepaste iconen/emoji voor projecten, epics en taken
 */

// Keywords → icon mappings (checked in order, first match wins)
const TASK_ICON_RULES: Array<{ keywords: string[]; icon: string }> = [
  // Bugs and fixes
  { keywords: ['bug', 'fix', 'broken', 'error', 'crash', 'issue'], icon: 'bug_report' },
  { keywords: ['hotfix', 'urgent fix', 'quick fix'], icon: 'auto_fix_high' },
  
  // Security
  { keywords: ['security', 'auth', 'permission', 'access', 'token', 'credential'], icon: 'lock' },
  
  // Features
  { keywords: ['feature', 'add', 'new', 'implement', 'create'], icon: 'new_releases' },
  { keywords: ['improve', 'enhance', 'upgrade', 'better'], icon: 'trending_up' },
  
  // Testing and QA
  { keywords: ['test', 'qa', 'quality', 'coverage'], icon: 'science' },
  
  // Documentation
  { keywords: ['doc', 'readme', 'guide', 'tutorial', 'comment'], icon: 'description' },
  
  // Refactoring and cleanup
  { keywords: ['refactor', 'cleanup', 'clean up', 'tech debt', 'lint'], icon: 'cleaning_services' },
  { keywords: ['build', 'compile', 'bundle', 'webpack', 'vite'], icon: 'build' },
  
  // Integration and API
  { keywords: ['api', 'endpoint', 'route', 'rest', 'graphql'], icon: 'api' },
  { keywords: ['integrat', 'webhook', 'connect', 'sync'], icon: 'integration_instructions' },
  
  // UI and Design
  { keywords: ['ui', 'ux', 'design', 'style', 'css', 'layout', 'component'], icon: 'design_services' },
  
  // Data and Database
  { keywords: ['database', 'db', 'schema', 'migration', 'query', 'sql'], icon: 'data_object' },
  { keywords: ['migrat'], icon: 'migration' },
  
  // Performance
  { keywords: ['performance', 'speed', 'optimi', 'fast', 'slow', 'cache'], icon: 'speed' },
  
  // Config and Settings
  { keywords: ['config', 'setting', 'option', 'env', 'environment'], icon: 'tune' },
  
  // Deploy and CI/CD
  { keywords: ['deploy', 'ci', 'cd', 'pipeline', 'release'], icon: 'cloud_upload' },
  
  // Notifications
  { keywords: ['notif', 'alert', 'email', 'message', 'discord', 'slack'], icon: 'notifications' },
]

const EPIC_ICON_RULES: Array<{ keywords: string[]; icon: string }> = [
  { keywords: ['launch', 'release', 'go live', 'mvp'], icon: 'rocket_launch' },
  { keywords: ['api', 'backend', 'server'], icon: 'api' },
  { keywords: ['ui', 'frontend', 'design', 'ux'], icon: 'palette' },
  { keywords: ['auth', 'security', 'permission'], icon: 'shield' },
  { keywords: ['database', 'storage', 'data'], icon: 'storage' },
  { keywords: ['deploy', 'devops', 'ci', 'cd'], icon: 'cloud_upload' },
  { keywords: ['notif', 'messaging', 'email'], icon: 'notifications' },
  { keywords: ['integrat', 'webhook', 'sync'], icon: 'sync_alt' },
  { keywords: ['performance', 'optimi', 'speed'], icon: 'speed' },
  { keywords: ['infra', 'setup', 'config'], icon: 'construction' },
  { keywords: ['refactor', 'architect'], icon: 'architecture' },
  { keywords: ['user', 'team', 'member', 'role'], icon: 'group' },
  { keywords: ['payment', 'billing', 'subscript', 'pricing'], icon: 'payments' },
  { keywords: ['search', 'filter', 'discover'], icon: 'search' },
]

const PROJECT_ICON_RULES: Array<{ keywords: string[]; icon: string }> = [
  { keywords: ['ops', 'hub', 'dashboard', 'admin'], icon: 'dashboard' },
  { keywords: ['schedule', 'calendar', 'booking'], icon: 'calendar_month' },
  { keywords: ['music', 'audio', 'playlist', 'spotify'], icon: 'library_music' },
  { keywords: ['agent', 'bot', 'ai', 'assistant'], icon: 'smart_toy' },
  { keywords: ['fitness', 'gym', 'workout', 'health'], icon: 'fitness_center' },
  { keywords: ['learn', 'education', 'school', 'course'], icon: 'school' },
  { keywords: ['shop', 'store', 'ecommerce', 'product'], icon: 'storefront' },
  { keywords: ['business', 'company', 'corporate'], icon: 'business' },
  { keywords: ['mobile', 'app', 'ios', 'android'], icon: 'smartphone' },
  { keywords: ['security', 'secure', 'protect'], icon: 'security' },
  { keywords: ['analytics', 'report', 'metrics', 'stats'], icon: 'analytics' },
  { keywords: ['monitor', 'observ', 'log'], icon: 'monitoring' },
  { keywords: ['support', 'help', 'ticket'], icon: 'support_agent' },
  { keywords: ['code', 'dev', 'software', 'tool'], icon: 'code' },
  { keywords: ['web', 'site', 'landing', 'page'], icon: 'language' },
]

/**
 * Find matching icon based on keywords in text.
 */
function findIcon(text: string, rules: Array<{ keywords: string[]; icon: string }>): string | null {
  const lower = text.toLowerCase()
  for (const rule of rules) {
    if (rule.keywords.some(kw => lower.includes(kw))) {
      return rule.icon
    }
  }
  return null
}

/**
 * Auto-assign icon for a task based on title and priority.
 * Returns null if no match found (caller should use default or leave empty).
 */
export function autoIconForTask(title: string, priority?: string): string | null {
  // Priority overrides for critical items
  if (priority === 'critical' || priority === 'high') {
    const lower = title.toLowerCase()
    if (lower.includes('bug') || lower.includes('fix') || lower.includes('broken')) {
      return 'bug_report'
    }
  }
  
  return findIcon(title, TASK_ICON_RULES)
}

/**
 * Auto-assign icon for an epic based on title.
 */
export function autoIconForEpic(title: string): string | null {
  return findIcon(title, EPIC_ICON_RULES)
}

/**
 * Auto-assign icon for a project based on name.
 */
export function autoIconForProject(name: string): string | null {
  return findIcon(name, PROJECT_ICON_RULES)
}
