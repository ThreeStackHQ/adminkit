import { Pool } from "pg";
import { getDb } from "@/lib/db";
import { auditLogs } from "@adminkit/db";

// Whitelist check: validate table/column name against schema cache
export function validateIdentifier(name: string): boolean {
  // Only allow alphanumeric + underscores, no SQL injection
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);
}

// Get the primary key column name for a table
export async function getPrimaryKey(
  pool: Pool,
  tableName: string
): Promise<string | null> {
  if (!validateIdentifier(tableName)) return null;

  const result = await pool.query(
    `SELECT kcu.column_name
     FROM information_schema.table_constraints tc
     JOIN information_schema.key_column_usage kcu
       ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
       AND tc.table_name = kcu.table_name
     WHERE tc.constraint_type = 'PRIMARY KEY'
       AND tc.table_schema = 'public'
       AND tc.table_name = $1
     LIMIT 1`,
    [tableName]
  );

  return (result.rows[0]?.column_name as string | undefined) ?? null;
}

// Write an audit log entry
export async function writeAuditLog(params: {
  workspaceId: string;
  databaseId: string;
  userId: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  tableName: string;
  rowId: string | null;
  changes: Record<string, unknown> | null;
}): Promise<void> {
  const db = getDb();
  await db.insert(auditLogs).values({
    workspaceId: params.workspaceId,
    databaseId: params.databaseId,
    userId: params.userId,
    action: params.action,
    tableName: params.tableName,
    rowId: params.rowId,
    changes: params.changes as unknown as Record<string, unknown>,
  });
}

// Type-aware value parsing
export function parseValue(value: unknown, dataType: string): unknown {
  if (value === null || value === undefined || value === "") return null;

  switch (dataType) {
    case "integer":
    case "bigint":
    case "smallint":
    case "int2":
    case "int4":
    case "int8":
      return parseInt(String(value), 10);
    case "numeric":
    case "decimal":
    case "real":
    case "double precision":
    case "float4":
    case "float8":
      return parseFloat(String(value));
    case "boolean":
    case "bool":
      return value === "true" || value === true || value === 1;
    default:
      return String(value);
  }
}
