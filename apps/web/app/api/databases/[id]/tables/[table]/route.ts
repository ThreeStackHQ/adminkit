import { NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { databases, decrypt, createCustomerDb } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";
import {
  validateIdentifier,
  getPrimaryKey,
  writeAuditLog,
} from "@/lib/customer-db";

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 50;
const MAX_ROWS = 1000;

interface Params {
  params: Promise<{ id: string; table: string }>;
}

async function getDatabase(databaseId: string, workspaceId: string) {
  const db = getDb();
  const [database] = await db
    .select()
    .from(databases)
    .where(
      and(
        eq(databases.id, databaseId),
        eq(databases.workspaceId, workspaceId)
      )
    )
    .limit(1);
  return database ?? null;
}

export async function GET(request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, table } = await params;

  if (!validateIdentifier(table)) {
    return NextResponse.json({ error: "Invalid table name" }, { status: 400 });
  }

  const database = await getDatabase(id, session.workspaceId);
  if (!database) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, parseInt(searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10))
  );
  const orderBy = searchParams.get("orderBy");
  const orderDir = searchParams.get("orderDir") === "desc" ? "DESC" : "ASC";
  const offset = (page - 1) * limit;

  if (orderBy && !validateIdentifier(orderBy)) {
    return NextResponse.json(
      { error: "Invalid orderBy column" },
      { status: 400 }
    );
  }

  const connectionUrl = decrypt(
    database.connectionStringEncrypted,
    database.connectionStringIv
  );
  const pool = createCustomerDb(connectionUrl);

  try {
    // Count query
    const countResult = await pool.query(
      `SELECT COUNT(*) as total FROM "${table}"`
    );
    const total = parseInt(countResult.rows[0]?.total as string, 10);

    // Main query with safe limit
    const effectiveLimit = Math.min(limit, MAX_ROWS - offset);
    if (effectiveLimit <= 0) {
      return NextResponse.json({ rows: [], total, page, limit });
    }

    // Use identifier quoting for dynamic table/column names
    const orderClause = orderBy
      ? `ORDER BY "${orderBy}" ${orderDir}`
      : "ORDER BY 1";

    const rowsResult = await pool.query(
      `SELECT * FROM "${table}" ${orderClause} LIMIT ${effectiveLimit} OFFSET ${offset}`
    );

    return NextResponse.json({
      rows: rowsResult.rows,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    });
  } finally {
    await pool.end();
  }
}

export async function POST(request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role === "viewer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id, table } = await params;

  if (!validateIdentifier(table)) {
    return NextResponse.json({ error: "Invalid table name" }, { status: 400 });
  }

  const database = await getDatabase(id, session.workspaceId);
  if (!database) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  const body = await request.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const connectionUrl = decrypt(
    database.connectionStringEncrypted,
    database.connectionStringIv
  );
  const pool = createCustomerDb(connectionUrl);

  try {
    const columns = Object.keys(body).filter(validateIdentifier);
    if (columns.length === 0) {
      return NextResponse.json({ error: "No valid columns" }, { status: 400 });
    }

    const values = columns.map((c) => body[c]);
    const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
    const columnList = columns.map((c) => `"${c}"`).join(", ");

    const result = await pool.query(
      `INSERT INTO "${table}" (${columnList}) VALUES (${placeholders}) RETURNING *`,
      values
    );

    const newRow = result.rows[0] as Record<string, unknown>;
    const pk = await getPrimaryKey(pool, table);

    await writeAuditLog({
      workspaceId: session.workspaceId,
      databaseId: id,
      userId: session.user.id,
      action: "INSERT",
      tableName: table,
      rowId: pk ? String(newRow[pk]) : null,
      changes: newRow,
    });

    return NextResponse.json(newRow, { status: 201 });
  } finally {
    await pool.end();
  }
}
