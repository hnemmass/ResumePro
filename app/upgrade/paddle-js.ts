"use client";

import type { CheckoutClient, CheckoutSession } from "@/lib/billing/checkout";

/** Paddle.js v2, from Paddle's own CDN as Paddle asks. */
const PADDLE_JS = "https://cdn.paddle.com/paddle/v2/paddle.js";

type PaddleJs = {
  Environment: { set(environment: "sandbox"): void };
  Initialize(options: { token: string }): void;
  Checkout: { open(options: Record<string, unknown>): void };
};

declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

let loading: Promise<PaddleJs> | null = null;

/** Loads and sets up Paddle.js once per page. */
function loadPaddle(client: CheckoutClient): Promise<PaddleJs> {
  loading ??= new Promise<PaddleJs>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PADDLE_JS;
    script.async = true;
    script.onload = () => {
      const paddle = window.Paddle;
      if (!paddle) return reject(new Error("Paddle.js did not start"));
      if (client.environment === "sandbox") paddle.Environment.set("sandbox");
      paddle.Initialize({ token: client.token });
      resolve(paddle);
    };
    script.onerror = () => reject(new Error("Paddle.js did not load"));
    document.head.append(script);
  }).catch((error: unknown) => {
    // A failed load can be tried again from the button.
    loading = null;
    throw error;
  });
  return loading;
}

/** Opens Paddle's checkout over the page. Paddle returns to /upgrade?paid=1. */
export async function openPaddleCheckout(
  client: CheckoutClient,
  session: CheckoutSession,
): Promise<void> {
  const paddle = await loadPaddle(client);
  paddle.Checkout.open({
    items: [{ priceId: session.priceId, quantity: 1 }],
    customer: { email: session.email },
    customData: session.customData,
    settings: {
      displayMode: "overlay",
      theme: "light",
      // The receipt goes to the address the account signs in with.
      allowLogout: false,
      successUrl: `${window.location.origin}/upgrade?paid=1`,
    },
  });
}
