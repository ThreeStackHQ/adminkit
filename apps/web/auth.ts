import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { users, workspaces, workspaceMembers } from "@adminkit/db";
import { getDb } from "@/lib/db";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const db = getDb();
        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.email, credentials.email as string))
          .limit(1);

        if (!user || !user.passwordHash) return null;

        const valid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) return false;

      const db = getDb();

      // Upsert user
      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.email, user.email))
        .limit(1);

      let userId: string;

      if (!existing) {
        // New user — create user + workspace
        const [newUser] = await db
          .insert(users)
          .values({
            email: user.email,
            name: user.name ?? null,
            image: user.image ?? null,
          })
          .returning();

        userId = newUser.id;

        // Create default workspace
        const [workspace] = await db
          .insert(workspaces)
          .values({
            name: `${user.name ?? user.email}'s Workspace`,
          })
          .returning();

        // Add user as admin
        await db.insert(workspaceMembers).values({
          workspaceId: workspace.id,
          userId: newUser.id,
          role: "admin",
        });
      } else {
        userId = existing.id;

        // Update profile image if OAuth
        if (account?.provider !== "credentials" && user.image) {
          await db
            .update(users)
            .set({ image: user.image, name: user.name ?? undefined })
            .where(eq(users.id, existing.id));
        }
      }

      // Attach userId to user object for session callback
      user.id = userId;
      return true;
    },

    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;

        // Load workspace context
        const db = getDb();
        const [membership] = await db
          .select({
            workspaceId: workspaceMembers.workspaceId,
            role: workspaceMembers.role,
          })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.userId, token.sub))
          .limit(1);

        if (membership) {
          (session as Record<string, unknown> & typeof session).workspaceId =
            membership.workspaceId;
          (session as Record<string, unknown> & typeof session).role =
            membership.role;
        }
      }
      return session;
    },

    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
      }
      return token;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  secret: process.env.AUTH_SECRET,
});
