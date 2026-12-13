import type { Metadata } from "next";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Applications · ResumePro" };

async function Applications() {
  const user = await requireUser();

  return (
    <>
      <AppBar email={user.email} link={{ href: "/account", label: "Account" }} />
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
          <AppBar link={{ href: "/account", label: "Account" }} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Applications />
    </Suspense>
  );
}
