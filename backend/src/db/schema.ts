import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  pgEnum,
  real,
} from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'

// Enums
export const projectStatusEnum = pgEnum('project_status', [
  'draft',
  'provisioning',
  'active',
  'archived',
  'failed',
])

export const epicStatusEnum = pgEnum('epic_status', [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
])

export const taskStatusEnum = pgEnum('task_status', [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
  'cancelled',
  'archived',
])

export const taskPriorityEnum = pgEnum('task_priority', [
  'low',
  'medium',
  'high',
  'critical',
])

export const provisioningStepEnum = pgEnum('provisioning_step', [
  'github_repo',
  'cloudflare_dns',
  'coolify_project',
  'coolify_database',
  'coolify_frontend',
  'coolify_backend',
  'health_check',
])

export const provisioningStatusEnum = pgEnum('provisioning_status', [
  'pending',
  'in_progress',
  'completed',
  'failed',
])

export const moltbotChannelEnum = pgEnum('moltbot_channel', [
  'web',
  'slack',
  'whatsapp',
  'discord',
])

export const commandStatusEnum = pgEnum('command_status', [
  'pending',
  'processing',
  'completed',
  'failed',
])

// CV-T45: Idea status enum
export const ideaStatusEnum = pgEnum('idea_status', [
  'draft',       // Just captured, not discussed
  'discussed',   // Team has discussed it
  'approved',    // Approved for implementation
  'rejected',    // Not moving forward
  'converted',   // Converted to task/epic
])

// ============================================
// Table: users
// ============================================
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }),
  passwordHash: text('password_hash'),
  githubToken: text('github_token'),
  telegramId: text('telegram_id'),
  discordId: text('discord_id'),
  githubUsername: text('github_username'),
  role: text('role').default('member'),
  profileColor: varchar('profile_color', { length: 7 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: business_units
// ============================================
export const businessUnits = pgTable('business_units', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  code: varchar('code', { length: 5 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: projects
// ============================================
export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessUnitId: uuid('business_unit_id').references(() => businessUnits.id),
  businessUnit: varchar('business_unit', { length: 20 }).notNull().default('codevier'),
  displayId: varchar('display_id', { length: 20 }).unique(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  description: text('description'),
  status: projectStatusEnum('status').default('draft').notNull(),

  // GitHub
  githubRepo: varchar('github_repo', { length: 255 }),
  githubOwner: varchar('github_owner', { length: 100 }),

  // Coolify
  coolifyProjectUuid: varchar('coolify_project_uuid', { length: 100 }),
  coolifyFrontendUuid: varchar('coolify_frontend_uuid', { length: 100 }),
  coolifyBackendUuid: varchar('coolify_backend_uuid', { length: 100 }),
  coolifyDbUuid: varchar('coolify_db_uuid', { length: 100 }),

  // URLs
  frontendUrl: varchar('frontend_url', { length: 500 }),
  backendUrl: varchar('backend_url', { length: 500 }),

  // Icon (Material Symbols icon name, e.g. "dashboard", "code", "rocket_launch")
  icon: text('icon'),

  // Support
  supportEnabled: boolean('support_enabled').default(false).notNull(),

  // Discord
  discordChannelIds: jsonb('discord_channel_ids'), // {"category":"123","idea":"123","tasks":"123","issues":"123","deploys":"123","notes":"123"}

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: epics
// ============================================
export const epics = pgTable('epics', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  displayId: varchar('display_id', { length: 20 }).unique(),
  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: epicStatusEnum('status').default('planned').notNull(),

  // Icon (Material Symbols icon name, e.g. "rocket_launch", "api", "shield")
  icon: text('icon'),

  // GitHub Milestone sync
  githubMilestoneId: integer('github_milestone_id'),
  githubMilestoneNumber: integer('github_milestone_number'),

  // Discord integration
  discordMessageId: text('discord_message_id'), // Discord message ID for reply threading

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: ideas (CV-T45)
// ============================================
export const ideas = pgTable('ideas', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  displayId: varchar('display_id', { length: 20 }).unique(),

  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: ideaStatusEnum('status').default('draft').notNull(),

  // Icon (Material Symbols icon name)
  icon: text('icon'),

  // Source of the idea (telegram, discord, meeting, etc.)
  source: varchar('source', { length: 50 }),

  // If converted to task or epic
  convertedToTaskId: uuid('converted_to_task_id').references(() => tasks.id, { onDelete: 'set null' }),
  convertedToEpicId: uuid('converted_to_epic_id').references(() => epics.id, { onDelete: 'set null' }),

  // Discord integration
  discordMessageId: text('discord_message_id'),
  discordThreadId: text('discord_thread_id'),

  // PRD (Product Requirements Document) - CV-T59
  prd: text('prd'),
  prdStatus: varchar('prd_status', { length: 50 }),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: tasks
// ============================================
export const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  epicId: uuid('epic_id').references(() => epics.id, { onDelete: 'set null' }),
  assigneeId: uuid('assignee_id').references(() => users.id),
  displayId: varchar('display_id', { length: 20 }).unique(),

  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: taskStatusEnum('status').default('backlog').notNull(),
  priority: taskPriorityEnum('priority').default('medium').notNull(),

  // Icon (Material Symbols icon name, e.g. "bug_report", "build", "code")
  icon: text('icon'),

  // Task classification
  isCodeTask: boolean('is_code_task').default(true).notNull(),

  // GitHub Issue sync
  githubIssueId: integer('github_issue_id'),
  githubIssueNumber: integer('github_issue_number'),

  // Discord integration
  discordMessageId: text('discord_message_id'), // Discord message ID for reply threading
  discordThreadId: text('discord_thread_id'), // Discord private thread ID for discussion

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: task_dependencies (CV-T133)
// Junction table for task blocking relationships
// ============================================
export const taskDependencies = pgTable('task_dependencies', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id')
    .references(() => tasks.id, { onDelete: 'cascade' })
    .notNull(), // The blocked task
  blockedByTaskId: uuid('blocked_by_task_id')
    .references(() => tasks.id, { onDelete: 'cascade' })
    .notNull(), // The blocker task
  createdAt: timestamp('created_at').defaultNow().notNull(),
})


// ============================================
// Table: time_entries
// ============================================
export const timeEntrySourceEnum = pgEnum('time_entry_source', [
  'manual',
  'timer',
  'quint',
  'quintcoder',
])

export const timeEntries = pgTable('time_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id')
    .references(() => tasks.id, { onDelete: 'cascade' })
    .notNull(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  startedAt: timestamp('started_at').notNull(),
  endedAt: timestamp('ended_at'),
  duration: integer('duration').notNull(), // in minutes
  description: text('description'),
  source: timeEntrySourceEnum('source').default('manual').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: moltbot_sessions
// ============================================
export const moltbotSessions = pgTable('moltbot_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id),
  channel: moltbotChannelEnum('channel').default('web').notNull(),
  channelId: varchar('channel_id', { length: 255 }),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastActivity: timestamp('last_activity').defaultNow().notNull(),
})

// ============================================
// Table: moltbot_commands
// ============================================
export const moltbotCommands = pgTable('moltbot_commands', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id')
    .references(() => moltbotSessions.id, { onDelete: 'cascade' })
    .notNull(),
  command: varchar('command', { length: 100 }).notNull(),
  payload: jsonb('payload'),
  status: commandStatusEnum('status').default('pending').notNull(),
  result: jsonb('result'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
})

// ============================================
// Table: provisioning_jobs
// ============================================
export const provisioningJobs = pgTable('provisioning_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  step: provisioningStepEnum('step').notNull(),
  status: provisioningStatusEnum('status').default('pending').notNull(),
  errorMessage: text('error_message'),
  retries: integer('retries').default(0).notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: webhook_events
// ============================================
export const webhookEvents = pgTable('webhook_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  payload: jsonb('payload').notNull(),
  processed: boolean('processed').default(false).notNull(),
  processedAt: timestamp('processed_at'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: project_secrets
// ============================================
export const projectSecrets = pgTable('project_secrets', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  key: varchar('key', { length: 255 }).notNull(),
  encryptedValue: text('encrypted_value').notNull(),
  isBuildtime: boolean('is_buildtime').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: platform_settings
// Platform-level secrets and config (GitHub token, Coolify token, etc.)
// ============================================
export const platformSettings = pgTable('platform_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  value: text('value').notNull(), // encrypted at rest
  sensitive: boolean('sensitive').default(true).notNull(), // mask in UI
  category: varchar('category', { length: 50 }).notNull(), // github, coolify, cloudflare, moltbot, general
  label: varchar('label', { length: 255 }), // human-readable label
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export type PlatformSetting = typeof platformSettings.$inferSelect
export type NewPlatformSetting = typeof platformSettings.$inferInsert

// ============================================
// Table: activity_log
// ============================================
export const activityLog = pgTable('activity_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id),
  projectId: uuid('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  action: varchar('action', { length: 100 }).notNull(),
  details: jsonb('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: password_reset_tokens
// ============================================
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: comments
// ============================================
export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'cascade' }),
  epicId: uuid('epic_id').references(() => epics.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: quint_api_keys
// ============================================
export const quintApiKeys = pgTable('quint_api_keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: varchar('name', { length: 255 }).notNull(), // e.g. "QuintCoder - Roland's laptop"
  keyHash: varchar('key_hash', { length: 255 }).notNull(), // bcrypt hash
  keyPrefix: varchar('key_prefix', { length: 10 }).notNull(), // first 8 chars for identification
  lastUsedAt: timestamp('last_used_at'),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: quint_team_status
// ============================================
export const quintTeamStatus = pgTable('quint_team_status', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  status: varchar('status', { length: 50 }).notNull().default('offline'), // online, coding, reviewing, meeting, offline
  currentTaskId: uuid('current_task_id').references(() => tasks.id, {
    onDelete: 'set null',
  }),
  currentProjectId: uuid('current_project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  statusMessage: varchar('status_message', { length: 500 }),
  lastHeartbeat: timestamp('last_heartbeat').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Relations
// ============================================

export const usersRelations = relations(users, ({ many }) => ({
  tasks: many(tasks),
  sessions: many(moltbotSessions),
  activities: many(activityLog),
  comments: many(comments),
  quintApiKeys: many(quintApiKeys),
  quintTeamStatus: many(quintTeamStatus),
  notifications: many(notifications),
}))

export const businessUnitsRelations = relations(businessUnits, ({ many }) => ({
  projects: many(projects),
}))

export const projectsRelations = relations(projects, ({ one, many }) => ({
  businessUnit: one(businessUnits, {
    fields: [projects.businessUnitId],
    references: [businessUnits.id],
  }),
  epics: many(epics),
  tasks: many(tasks),
  ideas: many(ideas), // CV-T45
  provisioningJobs: many(provisioningJobs),
  secrets: many(projectSecrets),
  variables: many(projectVariables),
  activities: many(activityLog),
  bugReports: many(bugReports),
  supportCodes: many(supportCodes),
}))

export const epicsRelations = relations(epics, ({ one, many }) => ({
  project: one(projects, {
    fields: [epics.projectId],
    references: [projects.id],
  }),
  tasks: many(tasks),
}))

// CV-T45: Ideas relations
export const ideasRelations = relations(ideas, ({ one }) => ({
  project: one(projects, {
    fields: [ideas.projectId],
    references: [projects.id],
  }),
  author: one(users, {
    fields: [ideas.authorId],
    references: [users.id],
  }),
  convertedTask: one(tasks, {
    fields: [ideas.convertedToTaskId],
    references: [tasks.id],
  }),
  convertedEpic: one(epics, {
    fields: [ideas.convertedToEpicId],
    references: [epics.id],
  }),
}))

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  project: one(projects, {
    fields: [tasks.projectId],
    references: [projects.id],
  }),
  epic: one(epics, {
    fields: [tasks.epicId],
    references: [epics.id],
  }),
  assignee: one(users, {
    fields: [tasks.assigneeId],
    references: [users.id],
  }),
  comments: many(comments),
  timeEntries: many(timeEntries),
  blockedBy: many(taskDependencies, { relationName: 'blockedTasks' }),
  blocking: many(taskDependencies, { relationName: 'blockerTasks' }),
}))

export const taskDependenciesRelations = relations(taskDependencies, ({ one }) => ({
  task: one(tasks, {
    fields: [taskDependencies.taskId],
    references: [tasks.id],
    relationName: 'blockedTasks',
  }),
  blockerTask: one(tasks, {
    fields: [taskDependencies.blockedByTaskId],
    references: [tasks.id],
    relationName: 'blockerTasks',
  }),
}))

export const timeEntriesRelations = relations(timeEntries, ({ one }) => ({
  task: one(tasks, {
    fields: [timeEntries.taskId],
    references: [tasks.id],
  }),
  user: one(users, {
    fields: [timeEntries.userId],
    references: [users.id],
  }),
}))

export const moltbotSessionsRelations = relations(
  moltbotSessions,
  ({ one, many }) => ({
    user: one(users, {
      fields: [moltbotSessions.userId],
      references: [users.id],
    }),
    commands: many(moltbotCommands),
  })
)

export const moltbotCommandsRelations = relations(
  moltbotCommands,
  ({ one }) => ({
    session: one(moltbotSessions, {
      fields: [moltbotCommands.sessionId],
      references: [moltbotSessions.id],
    }),
  })
)

export const provisioningJobsRelations = relations(
  provisioningJobs,
  ({ one }) => ({
    project: one(projects, {
      fields: [provisioningJobs.projectId],
      references: [projects.id],
    }),
  })
)

export const activityLogRelations = relations(activityLog, ({ one }) => ({
  user: one(users, {
    fields: [activityLog.userId],
    references: [users.id],
  }),
  project: one(projects, {
    fields: [activityLog.projectId],
    references: [projects.id],
  }),
}))

export const commentsRelations = relations(comments, ({ one }) => ({
  user: one(users, {
    fields: [comments.userId],
    references: [users.id],
  }),
  task: one(tasks, {
    fields: [comments.taskId],
    references: [tasks.id],
  }),
  epic: one(epics, {
    fields: [comments.epicId],
    references: [epics.id],
  }),
  project: one(projects, {
    fields: [comments.projectId],
    references: [projects.id],
  }),
}))

export const quintApiKeysRelations = relations(quintApiKeys, ({ one }) => ({
  user: one(users, {
    fields: [quintApiKeys.userId],
    references: [users.id],
  }),
}))

export const quintTeamStatusRelations = relations(
  quintTeamStatus,
  ({ one }) => ({
    user: one(users, {
      fields: [quintTeamStatus.userId],
      references: [users.id],
    }),
    currentTask: one(tasks, {
      fields: [quintTeamStatus.currentTaskId],
      references: [tasks.id],
    }),
    currentProject: one(projects, {
      fields: [quintTeamStatus.currentProjectId],
      references: [projects.id],
    }),
  })
)

// ============================================
// Table: notifications
// ============================================
export const notificationTypeEnum = pgEnum('notification_type', [
  'info',
  'warning',
  'success',
  'error',
])

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  message: text('message').notNull(),
  type: notificationTypeEnum('notification_type').default('info').notNull(),
  source: varchar('source', { length: 100 }),
  sourceUrl: text('source_url'),
  read: boolean('read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: bug_reports
// ============================================
export const bugReportStatusEnum = pgEnum('bug_report_status', [
  'pending_approval',
  'approved',
  'rejected',
  'triaged',
])

export const bugReportTypeEnum = pgEnum('bug_report_type', ['bug', 'feature'])

export const bugReports = pgTable('bug_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: bugReportTypeEnum('type').default('bug').notNull(),
  reportNumber: integer('report_number').notNull(),
  displayId: varchar('display_id', { length: 20 }).unique(),
  projectId: uuid('project_id').references(() => projects.id),
  reporterDiscordId: text('reporter_discord_id').notNull(),
  reporterDiscordName: text('reporter_discord_name'),
  reporterEmail: text('reporter_email').notNull(),
  description: text('description').notNull(),
  stepsToReproduce: text('steps_to_reproduce'),
  status: bugReportStatusEnum('status').default('pending_approval').notNull(),
  supportCode: text('support_code'),
  taskId: uuid('task_id').references(() => tasks.id),
  approvedBy: text('approved_by'),
  discordMessageId: text('discord_message_id'),
  discordChannelId: text('discord_channel_id'),
  discordThreadId: text('discord_thread_id'), // Discord private thread ID for discussion
  attachments: jsonb('attachments').$type<{url: string, filename: string, contentType: string}[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// ============================================
// Table: org_credentials
// General-purpose credential vault for org-wide API keys and secrets
// ============================================
export const credentialCategoryEnum = pgEnum('credential_category', [
  'api_key',
  'token',
  'secret',
  'certificate',
  'other',
])

export const orgCredentials = pgTable('org_credentials', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(), // Human-readable name, e.g. "Cloudflare API Token"
  key: varchar('key', { length: 100 }).notNull().unique(), // Slug, e.g. "cloudflare_api_token"
  encryptedValue: text('encrypted_value').notNull(), // AES-256-GCM encrypted
  description: text('description'), // Optional description/notes
  category: credentialCategoryEnum('category').default('api_key').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: project_variables
// Per-project environment variables and secrets
// ============================================
export const projectVariables = pgTable('project_variables', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  key: varchar('key', { length: 255 }).notNull(), // e.g. "DATABASE_URL"
  encryptedValue: text('encrypted_value').notNull(), // AES-256-GCM encrypted
  description: text('description'), // Optional description
  isSecret: boolean('is_secret').default(true).notNull(), // Whether to mask in UI
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: support_codes
// Verification codes for external bug/feature reporters
// ============================================
export const supportCodes = pgTable('support_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id).notNull(),
  code: text('code').notNull().unique(),
  userEmail: text('user_email').notNull(),
  userName: text('user_name'),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  isMultiUse: boolean('is_multi_use').default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}))

export const supportCodesRelations = relations(supportCodes, ({ one }) => ({
  project: one(projects, {
    fields: [supportCodes.projectId],
    references: [projects.id],
  }),
}))

export const bugReportsRelations = relations(bugReports, ({ one }) => ({
  project: one(projects, {
    fields: [bugReports.projectId],
    references: [projects.id],
  }),
  task: one(tasks, {
    fields: [bugReports.taskId],
    references: [tasks.id],
  }),
}))

// ============================================
// Relations: org_credentials & project_variables
// ============================================
export const projectVariablesRelations = relations(
  projectVariables,
  ({ one }) => ({
    project: one(projects, {
      fields: [projectVariables.projectId],
      references: [projects.id],
    }),
  })
)

// ============================================
// Table: task_assignments
// Remote task assignments from Quint → QuintCoder
// ============================================
export const taskAssignmentStatusEnum = pgEnum('task_assignment_status', [
  'pending',
  'accepted',
  'rejected',
  'completed',
])

export const taskAssignments = pgTable('task_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  targetUserId: uuid('target_user_id')
    .references(() => users.id)
    .notNull(),
  sourceUserId: uuid('source_user_id').references(() => users.id),
  sourcePlatform: varchar('source_platform', { length: 50 }),
  action: varchar('action', { length: 50 }).notNull(),
  payload: jsonb('payload').notNull().default({}),
  message: text('message'),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const taskAssignmentsRelations = relations(taskAssignments, ({ one }) => ({
  targetUser: one(users, {
    fields: [taskAssignments.targetUserId],
    references: [users.id],
    relationName: 'targetAssignments',
  }),
  sourceUser: one(users, {
    fields: [taskAssignments.sourceUserId],
    references: [users.id],
    relationName: 'sourceAssignments',
  }),
}))

// ============================================
// Table: pr_reviews
// Stores AI-generated PR reviews from the PR Review Agent
// ============================================
export const prReviews = pgTable('pr_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  prNumber: integer('pr_number').notNull(),
  prTitle: text('pr_title').notNull(),
  prAuthor: varchar('pr_author', { length: 255 }),
  prUrl: text('pr_url').notNull(),
  repoFullName: varchar('repo_full_name', { length: 255 }).notNull(),
  reviewText: text('review_text').notNull(),
  rating: varchar('rating', { length: 50 }), // 'looks_good', 'suggestions', 'issues_found'
  projectId: uuid('project_id').references(() => projects.id),
  githubCommentId: text('github_comment_id'),
  humanReviewed: boolean('human_reviewed').default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const prReviewsRelations = relations(prReviews, ({ one }) => ({
  project: one(projects, {
    fields: [prReviews.projectId],
    references: [projects.id],
  }),
}))

// ============================================
// Type exports
// ============================================
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type BusinessUnit = typeof businessUnits.$inferSelect
export type NewBusinessUnit = typeof businessUnits.$inferInsert
export type Project = typeof projects.$inferSelect
export type NewProject = typeof projects.$inferInsert
export type Epic = typeof epics.$inferSelect
export type NewEpic = typeof epics.$inferInsert
export type Task = typeof tasks.$inferSelect
export type NewTask = typeof tasks.$inferInsert
export type TaskDependency = typeof taskDependencies.$inferSelect
export type NewTaskDependency = typeof taskDependencies.$inferInsert
export type MoltbotSession = typeof moltbotSessions.$inferSelect
export type MoltbotCommand = typeof moltbotCommands.$inferSelect
export type ProvisioningJob = typeof provisioningJobs.$inferSelect
export type WebhookEvent = typeof webhookEvents.$inferSelect
export type ProjectSecret = typeof projectSecrets.$inferSelect
export type ActivityLogEntry = typeof activityLog.$inferSelect
export type Comment = typeof comments.$inferSelect
export type NewComment = typeof comments.$inferInsert
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect
export type QuintApiKey = typeof quintApiKeys.$inferSelect
export type NewQuintApiKey = typeof quintApiKeys.$inferInsert
export type QuintTeamStatus = typeof quintTeamStatus.$inferSelect
export type NewQuintTeamStatus = typeof quintTeamStatus.$inferInsert
export type BugReport = typeof bugReports.$inferSelect
export type NewBugReport = typeof bugReports.$inferInsert
export type SupportCode = typeof supportCodes.$inferSelect
export type NewSupportCode = typeof supportCodes.$inferInsert
export type OrgCredential = typeof orgCredentials.$inferSelect
export type NewOrgCredential = typeof orgCredentials.$inferInsert
export type ProjectVariable = typeof projectVariables.$inferSelect
export type NewProjectVariable = typeof projectVariables.$inferInsert
export type Notification = typeof notifications.$inferSelect
export type NewNotification = typeof notifications.$inferInsert
export type TaskAssignment = typeof taskAssignments.$inferSelect
export type NewTaskAssignment = typeof taskAssignments.$inferInsert
export type PrReview = typeof prReviews.$inferSelect
export type NewPrReview = typeof prReviews.$inferInsert
export type TimeEntry = typeof timeEntries.$inferSelect
export type NewTimeEntry = typeof timeEntries.$inferInsert

// ============================================
// Table: ai_channel_settings
// ============================================
export const aiChannelSettings = pgTable('ai_channel_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  channelType: text('channel_type').notNull(), // telegram, discord, opshub, quintcoder, webchat, etc.
  channelId: text('channel_id'), // e.g. telegram chat id, discord channel id, or 'global'
  label: text('label'), // Friendly name for UI
  primaryModel: text('primary_model').notNull(),
  fallbackModel: text('fallback_model'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export type AiChannelSetting = typeof aiChannelSettings.$inferSelect
export type NewAiChannelSetting = typeof aiChannelSettings.$inferInsert

// ============================================
// Table: meetings
// ============================================
export const meetings = pgTable('meetings', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),
  audioUrl: text('audio_url'),
  audioDuration: real('audio_duration'),
  transcript: text('transcript'),
  transcriptSegments: jsonb('transcript_segments'),
  summary: text('summary'),
  status: text('status').notNull().default('uploaded'),
  language: text('language').default('nl'),
  projectId: uuid('project_id').references(() => projects.id),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: meeting_action_items
// ============================================
export const meetingActionItems = pgTable('meeting_action_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  meetingId: uuid('meeting_id').references(() => meetings.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  description: text('description'),
  assigneeName: text('assignee_name'),
  assigneeId: uuid('assignee_id').references(() => users.id),
  deadline: text('deadline'),
  priority: text('priority').default('medium'),
  status: text('status').notNull().default('pending'),
  taskId: uuid('task_id').references(() => tasks.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Relations: meetings
export const meetingsRelations = relations(meetings, ({ one, many }) => ({
  project: one(projects, {
    fields: [meetings.projectId],
    references: [projects.id],
  }),
  createdByUser: one(users, {
    fields: [meetings.createdBy],
    references: [users.id],
  }),
  actionItems: many(meetingActionItems),
}))

export const meetingActionItemsRelations = relations(meetingActionItems, ({ one }) => ({
  meeting: one(meetings, {
    fields: [meetingActionItems.meetingId],
    references: [meetings.id],
  }),
  assignee: one(users, {
    fields: [meetingActionItems.assigneeId],
    references: [users.id],
  }),
  task: one(tasks, {
    fields: [meetingActionItems.taskId],
    references: [tasks.id],
  }),
}))

// Type exports for meetings
export type Meeting = typeof meetings.$inferSelect
export type NewMeeting = typeof meetings.$inferInsert
export type MeetingActionItem = typeof meetingActionItems.$inferSelect
export type NewMeetingActionItem = typeof meetingActionItems.$inferInsert

// ============================================
// Table: audit_logs (CV-T20)
// ============================================
export const auditActionEnum = pgEnum('audit_action', [
  'create',
  'update',
  'delete',
])

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  entityType: varchar('entity_type', { length: 100 }).notNull(), // tasks, projects, epics, ideas
  entityId: uuid('entity_id').notNull(), // ID of the modified entity
  action: auditActionEnum('action').notNull(),
  oldValue: jsonb('old_value'), // Previous state (null for create)
  newValue: jsonb('new_value'), // New state (null for delete)
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
})

// Relations: audit_logs
export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}))

// Type exports for audit_logs
export type AuditLog = typeof auditLogs.$inferSelect
export type NewAuditLog = typeof auditLogs.$inferInsert

// ============================================
// Table: playground_tasks (CV-T153)
// ============================================
export const playgroundTaskStatusEnum = pgEnum('playground_task_status', [
  'todo',
  'in_progress',
  'review',
  'done',
])

export const playgroundTasks = pgTable('playground_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: varchar('title', { length: 500 }).notNull(),
  description: text('description'),
  status: playgroundTaskStatusEnum('status').default('todo').notNull(),
  agentId: varchar('agent_id', { length: 50 }), // sage, bolt, wren
  projectId: uuid('project_id').references(() => playgroundProjects.id),
  deadline: timestamp('deadline'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: playground_projects (CV-T153)
// ============================================
export const playgroundProjectStatusEnum = pgEnum('playground_project_status', [
  'idea',
  'active',
  'completed',
  'archived',
])

export const playgroundProjects = pgTable('playground_projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  status: playgroundProjectStatusEnum('status').default('idea').notNull(),
  repoUrl: varchar('repo_url', { length: 500 }),
  demoUrl: varchar('demo_url', { length: 500 }),
  previewUrl: varchar('preview_url', { length: 500 }),
  techStack: text('tech_stack'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// Relations
export const playgroundTasksRelations = relations(playgroundTasks, ({ one }) => ({
  project: one(playgroundProjects, {
    fields: [playgroundTasks.projectId],
    references: [playgroundProjects.id],
  }),
}))

// ============================================
// Table: playground_docs (CV-T154)
// ============================================
export const playgroundDocTypeEnum = pgEnum('playground_doc_type', [
  'meeting_notes',
  'research',
  'prd',
  'architecture',
  'other',
])

export const playgroundDocs = pgTable('playground_docs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .references(() => playgroundProjects.id, { onDelete: 'cascade' })
    .notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  content: text('content'),
  docType: playgroundDocTypeEnum('doc_type').default('other').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// Relations
export const playgroundDocsRelations = relations(playgroundDocs, ({ one }) => ({
  project: one(playgroundProjects, {
    fields: [playgroundDocs.projectId],
    references: [playgroundProjects.id],
  }),
}))

// Update playground projects relations to include docs
export const playgroundProjectsRelationsUpdated = relations(playgroundProjects, ({ many }) => ({
  tasks: many(playgroundTasks),
  docs: many(playgroundDocs),
}))

// Type exports
export type PlaygroundTask = typeof playgroundTasks.$inferSelect
export type NewPlaygroundTask = typeof playgroundTasks.$inferInsert
export type PlaygroundProject = typeof playgroundProjects.$inferSelect
export type NewPlaygroundProject = typeof playgroundProjects.$inferInsert
export type PlaygroundDoc = typeof playgroundDocs.$inferSelect
export type NewPlaygroundDoc = typeof playgroundDocs.$inferInsert
