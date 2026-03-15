import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export { encrypt, decrypt } from "./encrypt";
export * from "./schema";

// Create AdminKit's own DB client (for metadata: workspaces, users, databases, audit_logs)
export function createAdminKitDb(connectionString?: string) {
  const url = connectionString || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  const pool = new Pool({ connectionString: url });
  return drizzle(pool, { schema });
}

// Create a dynamic client for a customer's database
export function createCustomerDb(connectionString: string) {
  const pool = new Pool({
    connectionString,
    max: 5, // limit connections
    connectionTimeoutMillis: 10000, // 10s timeout
    idleTimeoutMillis: 30000,
    statement_timeout: 10000, // 10s query timeout
  });
  return pool;
}

// Test a customer database connection
export async function testConnection(connectionString: string): Promise<void> {
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  try {
    await pool.query("SELECT 1");
  } finally {
    await pool.end();
  }
}
