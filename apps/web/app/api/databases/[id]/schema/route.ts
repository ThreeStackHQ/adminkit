import { NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { databases, decrypt, createCustomerDb } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";

interface SchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  isPK: boolean;
  isFK: boolean;
  default: string | null;
}

interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
}

interface Params {
  params: Promise<{ id: string }>;
}

const SCHEMA_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function GET(_request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = getDb();

  const [database] = await db
    .select()
    .from(databases)
    .where(
      and(eq(databases.id, id), eq(databases.workspaceId, session.workspaceId))
    )
    .limit(1);

  if (!database) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  // Return cached schema if fresh
  if (database.schemaCacheAt && database.schemaCache) {
    const age = Date.now() - new Date(database.schemaCacheAt).getTime();
    if (age < SCHEMA_CACHE_TTL_MS) {
      return NextResponse.json({
        tables: database.schemaCache as SchemaTable[],
        cached: true,
        cachedAt: database.schemaCacheAt,
      });
    }
  }

  // Fetch fresh schema
  const connectionUrl = decrypt(
    database.connectionStringEncrypted,
    database.connectionStringIv
  );

  const pool = createCustomerDb(connectionUrl);

  try {
    const result = await pool.query(`
      SELECT
        t.table_name,
        c.column_name,
        c.data_type,
        c.is_nullable,
        c.column_default,
        CASE WHEN tc.constraint_type = 'PRIMARY KEY' THEN true ELSE false END AS is_pk,
        CASE WHEN tc.constraint_type = 'FOREIGN KEY' THEN true ELSE false END AS is_fk
      FROM information_schema.tables t
      JOIN information_schema.columns c ON t.table_name = c.table_name AND t.table_schema = c.table_schema
      LEFT JOIN information_schema.table_constraints tc
        ON tc.table_name = t.table_name AND tc.table_schema = t.table_schema
        AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY')
      LEFT JOIN information_schema.key_column_usage kcu
        ON kcu.constraint_name = tc.constraint_name
        AND kcu.column_name = c.column_name
        AND kcu.table_name = t.table_name
      WHERE t.table_schema = 'public'
        AND t.table_type = 'BASE TABLE'
      ORDER BY t.table_name, c.ordinal_position
    `);

    // Group by table
    const tablesMap = new Map<string, SchemaTable>();

    for (const row of result.rows as Record<string, string | boolean>[] ) {
      const tableName = row.table_name as string;
      if (!tablesMap.has(tableName)) {
        tablesMap.set(tableName, { name: tableName, columns: [] });
      }

      const table = tablesMap.get(tableName)!;
      // Avoid duplicate columns (from JOIN)
      const exists = table.columns.some((c) => c.name === (row.column_name as string));
      if (!exists) {
        table.columns.push({
          name: row.column_name as string,
          type: row.data_type as string,
          nullable: row.is_nullable === "YES",
          isPK: row.is_pk === true,
          isFK: row.is_fk === true,
          default: (row.column_default as string | null) ?? null,
        });
      } else if (row.is_pk === true || row.is_fk === true) {
        // Update PK/FK flags
        const col = table.columns.find((c) => c.name === (row.column_name as string));
        if (col) {
          if (row.is_pk === true) col.isPK = true;
          if (row.is_fk === true) col.isFK = true;
        }
      }
    }

    const tables = Array.from(tablesMap.values());

    // Update cache
    await db
      .update(databases)
      .set({
        schemaCache: tables as unknown as Record<string, unknown>,
        schemaCacheAt: new Date(),
      })
      .where(eq(databases.id, id));

    return NextResponse.json({ tables, cached: false });
  } finally {
    await pool.end();
  }
}
