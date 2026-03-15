import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { users, workspaceMembers, workspaces } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";
import { canAddMember, type Plan } from "@/lib/tier";
import { Resend } from "resend";

const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(["viewer", "editor", "admin"]),
});

export async function GET() {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const members = await db
    .select({
      id: workspaceMembers.id,
      role: workspaceMembers.role,
      createdAt: workspaceMembers.createdAt,
      userId: users.id,
      email: users.email,
      name: users.name,
      image: users.image,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, session.workspaceId));

  return NextResponse.json(members);
}

export async function POST(request: Request) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const { email, role } = parsed.data;
  const db = getDb();

  // Get workspace + check plan limit
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, session.workspaceId))
    .limit(1);

  if (!workspace) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const allowed = await canAddMember(
    session.workspaceId,
    workspace.plan as Plan
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Member limit reached. Upgrade your plan to add more members." },
      { status: 403 }
    );
  }

  // Find or create user
  let [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    [user] = await db
      .insert(users)
      .values({ email })
      .returning();
  }

  // Check if already a member
  const [existing] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, session.workspaceId),
        eq(workspaceMembers.userId, user.id)
      )
    )
    .limit(1);

  if (existing) {
    return NextResponse.json(
      { error: "User is already a member of this workspace" },
      { status: 409 }
    );
  }

  // Add member
  const [member] = await db
    .insert(workspaceMembers)
    .values({
      workspaceId: session.workspaceId,
      userId: user.id,
      role,
    })
    .returning();

  // Send invite email
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: "AdminKit <noreply@threestack.io>",
        to: email,
        subject: `You've been invited to ${workspace.name} on AdminKit`,
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:0 auto;">
            <h2>You've been invited!</h2>
            <p>${session.user.email} has invited you to join <strong>${workspace.name}</strong> on AdminKit as a <strong>${role}</strong>.</p>
            <a href="${process.env.NEXTAUTH_URL}/signup" style="display:inline-block;background:#6366f1;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:16px;">Accept Invitation</a>
          </div>
        `,
      });
    } catch (e) {
      console.error("Failed to send invite email:", e);
    }
  }

  return NextResponse.json(
    {
      id: member.id,
      role: member.role,
      userId: user.id,
      email: user.email,
    },
    { status: 201 }
  );
}
