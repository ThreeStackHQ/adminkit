import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { databases } from "@adminkit/db";
import { encrypt, testConnection } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";

const createDatabaseSchema = z.object({
  name: z.string().min(1).max(100),
  connectionUrl: z.url({ message: "Invalid connection URL" }),
});

export async function GET() {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const dbs = await db
    .select({
      id: databases.id,
      name: databases.name,
      workspaceId: databases.workspaceId,
      schemaCacheAt: databases.schemaCacheAt,
      createdAt: databases.createdAt,
    })
    .from(databases)
    .where(eq(databases.workspaceId, session.workspaceId));

  return NextResponse.json(dbs);
}

export async function POST(request: Request) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createDatabaseSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, connectionUrl } = parsed.data;

    // Test connection before saving
    try {
      await testConnection(connectionUrl);
    } catch {
      return NextResponse.json(
        { error: "Could not connect to database. Check your connection URL." },
        { status: 422 }
      );
    }

    // Encrypt connection string
    const { encrypted, iv } = encrypt(connectionUrl);

    const db = getDb();
    const [database] = await db
      .insert(databases)
      .values({
        workspaceId: session.workspaceId,
        name,
        connectionStringEncrypted: encrypted,
        connectionStringIv: iv,
      })
      .returning({
        id: databases.id,
        name: databases.name,
        workspaceId: databases.workspaceId,
        schemaCacheAt: databases.schemaCacheAt,
        createdAt: databases.createdAt,
      });

    return NextResponse.json(database, { status: 201 });
  } catch (error) {
    console.error("Create database error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
