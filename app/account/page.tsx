import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/admin/access";
import { requireUser } from "@/lib/auth/require-user";
import { planLabel } from "@/lib/billing/describe";
import { planOf } from "@/lib/billing/paid";
import { signOut } from "./actions";
import { DeleteAccountForm } from "./delete-account-form";

export const metadata: Metadata = { title: "Account · ResumePro" };


async function Account() {
  const user = await requireUser();
  const { paid, listed, status } = await planOf(user);

  return (
    <>
      <AppBar links={SIGNED_IN_LINKS} current="/account" />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
        <h1 className="text-title font-semibold">Account</h1>
        <div className="flex flex-col items-start gap-3 rounded-lg border border-primary/15 bg-tint p-4">
          <p className="break-words">
            {user.email},{" "}
            <span
              className={`rounded-md px-2 py-0.5 font-semibold ${paid ? "bg-success-soft text-success" : "bg-accent text-primary"}`}
            >
              {planLabel(status, listed)}
            </span>
          </p>
          {paid ? null : (
            <Link href="/upgrade" className="inline-flex min-h-11 items-center underline">
              See the paid plan
            </Link>
          )}
          {isAdmin(user) ? (
            <Link href="/admin" className="inline-flex min-h-11 items-center underline">
              Open the admin page
            </Link>
          ) : null}
          <form action={signOut}>
          <Button type="submit" variant="outline" className="min-h-11">
            Sign out
          </Button>
          </form>
        </div>
        <DeleteAccountForm />
      </main>
    </>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={SIGNED_IN_LINKS} current="/account" />
          <PlaceholderRows />
        </>
      }
    >
      <Account />
    </Suspense>
  );
}
