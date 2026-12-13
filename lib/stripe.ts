import Stripe from "stripe";

import { env, stripeEnabled } from "@/lib/env";

let cached: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripeEnabled) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }
  if (!cached) {
    cached = new Stripe(env.STRIPE_SECRET_KEY!, {
      appInfo: { name: "CoachSlot", version: "1.0.0" },
      maxNetworkRetries: 2,
    });
  }
  return cached;
}

export { stripeEnabled };
