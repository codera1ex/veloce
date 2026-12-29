import { pgTable, text, integer, bigint, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Phase 1 foundation-only schema tables.
 * Business domain tables (tenants, members, billing, etc.) are intentionally
 * deferred to Phases 2-8 per IMPLEMENTATION_ROADMAP.md.
 */
export const foundationSchemaChecks = pgTable('foundation_schema_checks', {
  id: uuid('id').defaultRandom().primaryKey(),
  component: text('component').notNull(),
  schemaVersion: text('schema_version').notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow().notNull()
});

export const foundationJobFixtures = pgTable('foundation_job_fixtures', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobKey: text('job_key').notNull().unique(),
  jobType: text('job_type').notNull(),
  status: text('status').notNull().default('PENDING'),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(3),
  leaseOwner: text('lease_owner'),
  leaseFence: bigint('lease_fence', { mode: 'number' }).notNull().default(0),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  runAt: timestamp('run_at', { withTimezone: true }).defaultNow().notNull(),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export type FoundationJobFixtureRow = typeof foundationJobFixtures.$inferSelect;
