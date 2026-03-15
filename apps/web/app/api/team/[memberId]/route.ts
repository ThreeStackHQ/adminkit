import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, and, ne } from "drizzle-orm";
import { workspaceMembers } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";

const patchSchema = z.object({
  role: z.enum(["viewer", "editor", "admin"]),
});

interface Params {
  params: Promise<{ memberId: string }>;
}

export async function PATCH(request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const { memberId } = await params;
  const { role } = parsed.data;
  const db = getDb();

  const [updated] = await db
    .update(workspaceMembers)
    .set({ role })
    .where(
      and(
        eq(workspaceMembers.id, memberId),
        eq(workspaceMembers.workspaceId, session.workspaceId)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  return NextResponse.json(updated);
}

export async function DELETE(_request: Request, { params }: Params) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { memberId } = await params;
  const db = getDb();

  // Fetch the member to remove
  const [member] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.id, memberId),
        eq(workspaceMembers.workspaceId, session.workspaceId)
      )
    )
    .limit(1);

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  // Prevent removing self if only admin
  if (member.userId === session.user.id) {
    const otherAdmins = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, session.workspaceId),
          eq(workspaceMembers.role, "admin"),
          ne(workspaceMembers.userId, session.user.id)
        )
      );

    if (otherAdmins.length === 0) {
      return NextResponse.json(
        {
          error:
            "Cannot remove the only admin. Assign another admin first.",
        },
        { status: 409 }
      );
    }
  }

  await db
    .delete(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.id, memberId),
        eq(workspaceMembers.workspaceId, session.workspaceId)
      )
    );

  return NextResponse.json({ success: true });
}
