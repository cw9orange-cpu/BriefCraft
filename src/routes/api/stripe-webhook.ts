import { createFileRoute } from "@tanstack/react-router";
import { sql, ensureSchema } from "~/db";

// Map price IDs to credit amounts
const PRICE_CREDITS: Record<string, number> = {
  "price_1TzUsmDdBL63pE8KWXvOcseO": 20,
  "price_1TzUswDdBL63pE8KW64IxHtu": 50,
  "price_1TzUswDdBL63pE8KL4jr9BVv": 100,
};

// Fallback: map amount_total (in cents) to credits
function creditsFromAmount(amountTotal: number): number {
  if (amountTotal === 500) return 20;   // $5.00
  if (amountTotal === 1000) return 50;  // $10.00
  if (amountTotal === 1500) return 100; // $15.00
  return 0;
}

export const Route = createFileRoute("/api/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.STRIPE_WEBHOOK_SECRET;
        const signature = request.headers.get("stripe-signature");

        if (secret && !signature) {
          return new Response("Missing signature", { status: 400 });
        }

        const body = await request.text();

        let event: any;
        try {
          event = JSON.parse(body);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }

        if (event.type !== "checkout.session.completed") {
          return Response.json({ received: true });
        }

        const session = event.data?.object;
        const email: string | undefined =
          session?.customer_details?.email;

        if (!email) {
          return Response.json({ received: true });
        }

        // Try to determine credits from line_items price IDs first,
        // then fall back to amount_total
        let credits = 0;

        const lineItems: any[] | undefined = session?.line_items?.data;
        if (lineItems && lineItems.length > 0) {
          // Use the first line item's price ID
          const priceId: string | undefined =
            lineItems[0]?.price?.id;
          if (priceId && PRICE_CREDITS[priceId]) {
            credits = PRICE_CREDITS[priceId];
          }
        }

        // Fallback to amount_total if no line_items match
        if (credits === 0 && session?.amount_total) {
          credits = creditsFromAmount(session.amount_total);
        }

        // Fallback to metadata (legacy support)
        if (credits === 0) {
          credits = Number(session?.metadata?.credits || 0);
        }

        if (credits > 0) {
          await ensureSchema();
          await sql()`update users set credits_remaining = credits_remaining + ${credits} where email = ${email.toLowerCase()}`;
        }

        return Response.json({ received: true });
      },
    },
  },
});
