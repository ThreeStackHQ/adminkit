/**
 * Suggested Material Symbols icons for project management.
 * Quint can pick any of these when creating projects, epics, or tasks.
 *
 * Format: { icon_name: 'Description / use-case' }
 *
 * Full catalog: https://fonts.google.com/icons?icon.set=Material+Symbols
 * Any valid Material Symbols icon name works — this list is just a curated subset.
 */

export const SUGGESTED_ICONS = {
  // ─── Projects ──────────────────────────────────────────
  dashboard: 'Dashboard / Overview',
  code: 'Software / Code project',
  language: 'Website / Web app',
  terminal: 'CLI / Developer tools',
  psychology: 'AI / Machine learning',
  smart_toy: 'Bot / Agent / Automation',
  robot_2: 'Robot / AI assistant',
  business: 'Business / Corporate',
  storefront: 'E-commerce / Store',
  fitness_center: 'Fitness / Health',
  school: 'Education / Learning',
  library_music: 'Music / Audio',
  calendar_month: 'Scheduling / Calendar',
  analytics: 'Analytics / Reporting',
  security: 'Security / Privacy',
  cloud: 'Cloud / Infrastructure',
  smartphone: 'Mobile app',
  devices: 'Multi-platform',
  monitoring: 'Monitoring / Observability',
  support_agent: 'Support / Help desk',

  // ─── Epics ─────────────────────────────────────────────
  rocket_launch: 'Launch / Major milestone',
  api: 'API / Backend integration',
  palette: 'UI / Design / Frontend',
  shield: 'Auth / Security feature',
  storage: 'Database / Storage',
  cloud_upload: 'Deploy / CI/CD / DevOps',
  notifications: 'Notifications / Messaging',
  sync_alt: 'Integration / Sync / Webhook',
  speed: 'Performance / Optimization',
  construction: 'Infrastructure / Setup',
  architecture: 'Architecture / Refactor',
  group: 'User management / Teams',
  payments: 'Payments / Billing',
  search: 'Search / Discovery',
  settings: 'Settings / Configuration',

  // ─── Tasks ─────────────────────────────────────────────
  bug_report: 'Bug fix',
  build: 'Refactor / Build',
  science: 'Testing / QA',
  description: 'Documentation',
  task: 'General task',
  edit_note: 'Content / Copy',
  data_object: 'Data / Schema work',
  design_services: 'Design / UI work',
  integration_instructions: 'Integration / API work',
  auto_fix_high: 'Quick fix / Hotfix',
  tune: 'Configuration / Tuning',
  lock: 'Security fix / Access control',
  translate: 'i18n / Localization',
  accessibility: 'Accessibility',
  cleaning_services: 'Cleanup / Tech debt',
  trending_up: 'Improvement / Enhancement',
  new_releases: 'New feature',
  migration: 'Migration / Data move',
} as const

export type SuggestedIconName = keyof typeof SUGGESTED_ICONS
