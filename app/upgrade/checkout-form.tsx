"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { StepBar } from "@/components/step-bar";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { PLAN_KEYS, PLANS } from "@/lib/billing/plans";
import { REFUND_DAYS } from "@/lib/legal/seller";
import { startCheckout } from "./actions";
import { openPaddleCheckout } from "./paddle-js";

const perMonth = (key: (typeof PLAN_KEYS)[number]) =>
  (PLANS[key].priceUsd / PLANS[key].months).toFixed(2);

/** `open` is false until a checkout provider is set up. */
export function CheckoutForm({ open }: { open: boolean }) {
  const [state, action, pending] = useActionState(startCheckout, {});
  const [openFailed, setOpenFailed] = useState<object | null>(null);
  const opened = useRef<object | null>(null);
  const hydrated = useHydrated();

  // Each press returns a new state, so each press opens checkout once.
  useEffect(() => {
    if (!state.checkout || opened.current === state) return;
    opened.current = state;
    openPaddleCheckout(state.checkout.client, state.checkout.session).catch(() =>
      setOpenFailed(state),
    );
  }, [state]);
  const error =
    state.error ??
    (openFailed === state
      ? "We couldn't open checkout. Nothing was charged. Try again."
      : undefined);

  return (
    <form action={action} className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-8">
        <h1 className="text-title font-semibold">Get the paid plan</h1>
        <ul className="flex flex-col gap-2 rounded-lg border border-primary/15 bg-tint p-4">
          <li>A resume tailored to each job, with every change for you to accept or reject</li>
          <li>As many job analyses as you need</li>
          <li className="text-sm text-muted-foreground">
            Up to 3 tailored resumes a day, and 50 in 30 days
          </li>
        </ul>
        <fieldset className="flex flex-col gap-2" disabled={!open}>
          <legend className="mb-2 font-semibold">How long</legend>
          {PLAN_KEYS.map((key, index) => (
            <label
              key={key}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:disabled]:cursor-default"
            >
              <input
                type="radio"
                name="plan"
                value={key}
                defaultChecked={index === 0}
                className="size-4 accent-primary"
              />
              <span className="mr-auto font-semibold">{PLANS[key].label}</span>
              <span>
                <span className="font-semibold">${PLANS[key].priceUsd}</span>
                {PLANS[key].months > 1 ? (
                  <span className="text-sm text-muted-foreground"> (${perMonth(key)} a month)</span>
                ) : null}
              </span>
            </label>
          ))}
        </fieldset>
        {open ? (
          <p className="text-sm text-muted-foreground">
            You pay in Paddle&apos;s secure checkout. The plan renews until you cancel it.
          </p>
        ) : (
          <p className="rounded-md bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
            Payment isn&apos;t open yet. Your free job analysis still works.
          </p>
        )}
        <p className="text-sm">
          <Link className="underline" href="/terms">
            Terms
          </Link>
          {" · "}
          <Link className="underline" href="/refunds">
            Full refund within {REFUND_DAYS} days
          </Link>
        </p>
        {error ? (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </main>
      <StepBar current="Review">
        <Button
          type="submit"
          className="w-full split:w-auto"
          disabled={!open || !hydrated || pending}
          focusableWhenDisabled={pending}
        >
          {open ? "Continue to checkout" : "Checkout opens soon"}
        </Button>
      </StepBar>
    </form>
  );
}
