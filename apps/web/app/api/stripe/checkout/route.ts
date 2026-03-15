import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { workspaces } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getSessionWithWorkspace } from "@/lib/session";
import { getStripe } from "@/lib/stripe";

const checkoutSchema = z.object({
  plan: z.enum(["indie", "team"]),
});

export async function POST(request: Request) {
  const session = await getSessionWithWorkspace();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  const { plan } = parsed.data;
  const priceId =
    plan === "indie"
      ? process.env.STRIPE_PRICE_INDIE
      : process.env.STRIPE_PRICE_TEAM;

  if (!priceId) {
    return NextResponse.json(
      { error: "Stripe price not configured" },
      { status: 500 }
    );
  }

  const db = getDb();
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, session.workspaceId))
    .limit(1);

  if (!workspace) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const stripe = getStripe();
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${baseUrl}/dashboard/billing?success=true`,
    cancel_url: `${baseUrl}/dashboard/billing?canceled=true`,
    customer: workspace.stripeCustomerId ?? undefined,
    metadata: {
      workspaceId: session.workspaceId,
      plan,
    },
    subscription_data: {
      metadata: {
        workspaceId: session.workspaceId,
      },
    },
  });

  return NextResponse.json({ url: checkoutSession.url });
}
