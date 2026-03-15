import { eq } from "drizzle-orm";
import { databases, workspaceMembers } from "@adminkit/db";
import { getDb } from "@/lib/db";

export type Plan = "free" | "indie" | "team";

export const PLAN_LIMITS: Record<Plan, { databases: number; members: number }> = {
  free: { databases: 1, members: 1 },
  indie: { databases: 5, members: 5 },
  team: { databases: Infinity, members: Infinity },
};

export async function canAddDatabase(
  workspaceId: string,
  plan: Plan
): Promise<boolean> {
  const limit = PLAN_LIMITS[plan].databases;
  if (limit === Infinity) return true;

  const db = getDb();
  const result = await db
    .select({ id: databases.id })
    .from(databases)
    .where(eq(databases.workspaceId, workspaceId));

  return result.length < limit;
}

export async function canAddMember(
  workspaceId: string,
  plan: Plan
): Promise<boolean> {
  const limit = PLAN_LIMITS[plan].members;
  if (limit === Infinity) return true;

  const db = getDb();
  const result = await db
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  return result.length < limit;
}
