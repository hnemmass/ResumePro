import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { paidStatus } from "@/lib/billing/access";
import { checkoutProvider } from "@/lib/billing/checkout";
import { planLabel } from "@/lib/billing/describe";
import { listedAsPaying } from "@/lib/billing/paid";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Paid plan · ResumePro" };

async function Upgrade() {
  const user = await requireUser();
  const listed = user.emailVerified && listedAsPaying(user);
  const status = await paidStatus(user.id);

  if (listed || status.paid) {
    return (
      <>
        <AppBar email={user.email} links={SIGNED_IN_LINKS} />
        <main className="mx-auto flex w-full max-w-md flex-col items-start gap-4 px-4 py-8">
          <h1 className="text-title font-semibold">You have the paid plan</h1>
          <p className="rounded-md bg-success-soft px-3 py-1.5 font-semibold text-success">
            {planLabel(status, listed)}
          </p>
          <Link href="/applications" className={buttonVariants({ className: "min-h-11" })}>
            Go to your applications
          </Link>
        </main>
      </>
    );
  }

  return (
    <>
      <AppBar email={user.email} links={SIGNED_IN_LINKS} />
      <CheckoutForm open={checkoutProvider() !== null} />
    </>
  );
}

export default function UpgradePage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={SIGNED_IN_LINKS} />
          <PlaceholderRows />
        </>
      }
    >
      <Upgrade />
    </Suspense>
  );
}
