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

interface Params {
  params: Promise<{ id: string; table: string; rowId: string }>;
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

export async function GET(_request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, table, rowId } = await params;

  if (!validateIdentifier(table)) {
    return NextResponse.json({ error: "Invalid table name" }, { status: 400 });
  }

  const database = await getDatabase(id, session.workspaceId);
  if (!database) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  const connectionUrl = decrypt(
    database.connectionStringEncrypted,
    database.connectionStringIv
  );
  const pool = createCustomerDb(connectionUrl);

  try {
    const pk = await getPrimaryKey(pool, table);
    if (!pk) {
      return NextResponse.json(
        { error: "No primary key found for table" },
        { status: 422 }
      );
    }

    const result = await pool.query(
      `SELECT * FROM "${table}" WHERE "${pk}" = $1 LIMIT 1`,
      [rowId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Row not found" }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } finally {
    await pool.end();
  }
}

export async function PUT(request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role === "viewer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id, table, rowId } = await params;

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
    const pk = await getPrimaryKey(pool, table);
    if (!pk) {
      return NextResponse.json(
        { error: "No primary key found for table" },
        { status: 422 }
      );
    }

    const columns = Object.keys(body).filter(
      (c) => validateIdentifier(c) && c !== pk
    );
    if (columns.length === 0) {
      return NextResponse.json(
        { error: "No valid columns to update" },
        { status: 400 }
      );
    }

    const setClause = columns
      .map((c, i) => `"${c}" = $${i + 1}`)
      .join(", ");
    const values = columns.map((c) => body[c]);
    values.push(rowId);

    const result = await pool.query(
      `UPDATE "${table}" SET ${setClause} WHERE "${pk}" = $${columns.length + 1} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Row not found" }, { status: 404 });
    }

    const updated = result.rows[0] as Record<string, unknown>;
    await writeAuditLog({
      workspaceId: session.workspaceId,
      databaseId: id,
      userId: session.user.id,
      action: "UPDATE",
      tableName: table,
      rowId,
      changes: { before: null, after: updated },
    });

    return NextResponse.json(updated);
  } finally {
    await pool.end();
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id, table, rowId } = await params;

  if (!validateIdentifier(table)) {
    return NextResponse.json({ error: "Invalid table name" }, { status: 400 });
  }

  const database = await getDatabase(id, session.workspaceId);
  if (!database) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  const connectionUrl = decrypt(
    database.connectionStringEncrypted,
    database.connectionStringIv
  );
  const pool = createCustomerDb(connectionUrl);

  try {
    const pk = await getPrimaryKey(pool, table);
    if (!pk) {
      return NextResponse.json(
        { error: "No primary key found for table" },
        { status: 422 }
      );
    }

    // Fetch row before delete for audit log
    const beforeResult = await pool.query(
      `SELECT * FROM "${table}" WHERE "${pk}" = $1 LIMIT 1`,
      [rowId]
    );

    if (beforeResult.rows.length === 0) {
      return NextResponse.json({ error: "Row not found" }, { status: 404 });
    }

    await pool.query(
      `DELETE FROM "${table}" WHERE "${pk}" = $1`,
      [rowId]
    );

    await writeAuditLog({
      workspaceId: session.workspaceId,
      databaseId: id,
      userId: session.user.id,
      action: "DELETE",
      tableName: table,
      rowId,
      changes: beforeResult.rows[0] as Record<string, unknown>,
    });

    return NextResponse.json({ success: true });
  } finally {
    await pool.end();
  }
}
