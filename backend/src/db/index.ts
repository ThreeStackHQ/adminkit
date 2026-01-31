import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema.js'
import * as branchSchema from './schema-branches.js'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required')
}

// Create postgres client
const client = postgres(connectionString)

// Create drizzle instance with all schemas
export const db = drizzle(client, { schema: { ...schema, ...branchSchema } })

// Export schema for use in queries
export * from './schema.js'
export * from './schema-branches.js'
