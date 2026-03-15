import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { workspaces } from "@adminkit/db";
import { getDb } from "@/lib/db";
import { getStripe } from "@/lib/stripe";

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "No signature" }, { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 }
    );
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const db = getDb();

  switch (event.type) {
    case "checkout.session.completed": {
      const checkoutSession = event.data.object as Stripe.Checkout.Session;
      const workspaceId = checkoutSession.metadata?.workspaceId;
      const plan = checkoutSession.metadata?.plan as "indie" | "team" | undefined;

      if (workspaceId && plan) {
        await db
          .update(workspaces)
          .set({
            plan,
            stripeCustomerId: checkoutSession.customer as string,
            stripeSubscriptionId: checkoutSession.subscription as string,
          })
          .where(eq(workspaces.id, workspaceId));
      }
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const workspaceId = subscription.metadata?.workspaceId;

      if (workspaceId) {
        await db
          .update(workspaces)
          .set({
            plan: "free",
            stripeSubscriptionId: null,
          })
          .where(eq(workspaces.id, workspaceId));
      }
      break;
    }

    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const workspaceId = subscription.metadata?.workspaceId;

      if (workspaceId && subscription.status === "active") {
        // Plan may have changed — derive from price id
        const priceId = subscription.items.data[0]?.price.id;
        let plan: "free" | "indie" | "team" = "free";

        if (priceId === process.env.STRIPE_PRICE_INDIE) plan = "indie";
        if (priceId === process.env.STRIPE_PRICE_TEAM) plan = "team";

        await db
          .update(workspaces)
          .set({ plan })
          .where(eq(workspaces.id, workspaceId));
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
