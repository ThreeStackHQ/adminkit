import { NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { databases } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = getDb();

  const [database] = await db
    .select({
      id: databases.id,
      name: databases.name,
      workspaceId: databases.workspaceId,
      schemaCacheAt: databases.schemaCacheAt,
      createdAt: databases.createdAt,
    })
    .from(databases)
    .where(
      and(eq(databases.id, id), eq(databases.workspaceId, session.workspaceId))
    )
    .limit(1);

  if (!database) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  return NextResponse.json(database);
}

export async function DELETE(_request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const db = getDb();

  const [deleted] = await db
    .delete(databases)
    .where(
      and(eq(databases.id, id), eq(databases.workspaceId, session.workspaceId))
    )
    .returning({ id: databases.id });

  if (!deleted) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
