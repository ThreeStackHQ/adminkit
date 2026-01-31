import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
} from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { projects, users, tasks } from './schema.js'

// ============================================
// Enums
// ============================================
export const branchStatusEnum = pgEnum('branch_status', ['active', 'stale', 'merged', 'deleted'])

export const releaseItemTypeEnum = pgEnum('release_item_type', ['task', 'pr', 'fix', 'other'])

// ============================================
// Table: branches
// ============================================
export const branches = pgTable('branches', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  name: varchar('name', { length: 500 }).notNull(),
  sha: varchar('sha', { length: 40 }).notNull(),
  status: branchStatusEnum('status').default('active').notNull(),
  authorGithub: varchar('author_github', { length: 255 }),
  authorUserId: uuid('author_user_id').references(() => users.id),
  isDefault: boolean('is_default').default(false).notNull(),
  aheadBy: integer('ahead_by').default(0),
  behindBy: integer('behind_by').default(0),
  lastCommitMessage: text('last_commit_message'),
  lastCommitDate: timestamp('last_commit_date'),
  linkedTaskId: uuid('linked_task_id').references(() => tasks.id, { onDelete: 'set null' }),
  prNumber: integer('pr_number'),
  prUrl: text('pr_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ============================================
// Table: releases
// ============================================
export const releases = pgTable('releases', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  version: varchar('version', { length: 50 }).notNull(),
  title: varchar('title', { length: 500 }),
  changelog: text('changelog'),
  githubReleaseId: text('github_release_id'),
  githubReleaseUrl: text('github_release_url'),
  tagName: varchar('tag_name', { length: 100 }),
  targetCommitish: varchar('target_commitish', { length: 255 }),
  isDraft: boolean('is_draft').default(false).notNull(),
  isPrerelease: boolean('is_prerelease').default(false).notNull(),
  deployedStaging: boolean('deployed_staging').default(false),
  deployedStagingAt: timestamp('deployed_staging_at'),
  deployedProduction: boolean('deployed_production').default(false),
  deployedProductionAt: timestamp('deployed_production_at'),
  createdBy: uuid('created_by').references(() => users.id),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Table: release_items
// ============================================
export const releaseItems = pgTable('release_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  releaseId: uuid('release_id').references(() => releases.id, { onDelete: 'cascade' }).notNull(),
  type: releaseItemTypeEnum('type').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  prNumber: integer('pr_number'),
  prUrl: text('pr_url'),
  commitSha: varchar('commit_sha', { length: 40 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ============================================
// Relations
// ============================================
export const branchesRelations = relations(branches, ({ one }) => ({
  project: one(projects, {
    fields: [branches.projectId],
    references: [projects.id],
  }),
  author: one(users, {
    fields: [branches.authorUserId],
    references: [users.id],
  }),
  linkedTask: one(tasks, {
    fields: [branches.linkedTaskId],
    references: [tasks.id],
  }),
}))

export const releasesRelations = relations(releases, ({ one, many }) => ({
  project: one(projects, {
    fields: [releases.projectId],
    references: [projects.id],
  }),
  createdByUser: one(users, {
    fields: [releases.createdBy],
    references: [users.id],
  }),
  items: many(releaseItems),
}))

export const releaseItemsRelations = relations(releaseItems, ({ one }) => ({
  release: one(releases, {
    fields: [releaseItems.releaseId],
    references: [releases.id],
  }),
  task: one(tasks, {
    fields: [releaseItems.taskId],
    references: [tasks.id],
  }),
}))

// ============================================
// Type exports
// ============================================
export type Branch = typeof branches.$inferSelect
export type NewBranch = typeof branches.$inferInsert
export type Release = typeof releases.$inferSelect
export type NewRelease = typeof releases.$inferInsert
export type ReleaseItem = typeof releaseItems.$inferSelect
export type NewReleaseItem = typeof releaseItems.$inferInsert
