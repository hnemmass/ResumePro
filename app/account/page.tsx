import type { Metadata } from "next";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { signOut } from "./actions";
import { DeleteAccountForm } from "./delete-account-form";

export const metadata: Metadata = { title: "Account · ResumePro" };


async function Account() {
  const user = await requireUser();

  return (
    <>
      <AppBar links={SIGNED_IN_LINKS} current="/account" />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
        <h1 className="text-title font-semibold">Account</h1>
        <p className="break-words">{user.email}, free plan</p>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="min-h-11">
            Sign out
          </Button>
        </form>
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
