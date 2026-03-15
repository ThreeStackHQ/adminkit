import { auth } from "@/auth";

export interface SessionWithWorkspace {
  user: {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
  };
  workspaceId: string;
  role: string;
}

export async function getSessionWithWorkspace(): Promise<SessionWithWorkspace | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const s = session as Record<string, unknown> & typeof session;
  if (!s.workspaceId) return null;

  return {
    user: {
      id: session.user.id,
      email: session.user.email ?? "",
      name: session.user.name,
      image: session.user.image,
    },
    workspaceId: s.workspaceId as string,
    role: (s.role as string) ?? "viewer",
  };
}
