import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { hasProfile } from "@/lib/db/profile";

export const metadata: Metadata = { title: "Applications · ResumePro" };

const LINKS = [
  { href: "/profile", label: "Profile" },
  { href: "/account", label: "Account" },
] as const;

async function Applications() {
  const user = await requireUser();
  // A new user starts with the profile: there is nothing to tailor without one.
  if (!(await hasProfile(user.id))) redirect("/profile");

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title font-semibold">Applications</h1>
          <Button disabled>New job</Button>
        </div>
        <p>No applications yet.</p>
        <p className="text-sm text-muted-foreground">
          Adding a job is not available yet.
        </p>
      </main>
    </>
  );
}

export default function ApplicationsPage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Applications />
    </Suspense>
  );
}
