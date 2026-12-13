import type { Metadata } from "next";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { signOut } from "./actions";
import { DeleteAccountForm } from "./delete-account-form";

export const metadata: Metadata = { title: "Account · ResumePro" };

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/applications", label: "Applications" },
] as const;

async function Account() {
  const user = await requireUser();

  return (
    <>
      <AppBar links={LINKS} />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
        <h1 className="text-title font-semibold">Account</h1>
        <p className="break-words">{user.email} · Free plan</p>
        <form action={signOut} className="flex flex-col">
          <Button type="submit">Sign out</Button>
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
          <AppBar links={LINKS} />
          <PlaceholderRows />
        </>
      }
    >
      <Account />
    </Suspense>
  );
}
