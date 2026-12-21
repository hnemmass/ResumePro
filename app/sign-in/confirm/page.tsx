import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { pendingLinkEmail } from "@/lib/auth/link-token";
import { getCurrentUser } from "@/lib/auth/require-user";
import { ConfirmForm } from "./confirm-form";

export const metadata: Metadata = { title: "Confirm sign-in · ResumePro" };

async function Confirm({
  searchParams,
}: Pick<PageProps<"/sign-in/confirm">, "searchParams">) {
  const { token } = await searchParams;
  // The lookup reads the clock, which only a request may do.
  await io();
  const email =
    typeof token === "string" && token ? await pendingLinkEmail(token) : null;
  // A used or expired link has nothing to confirm.
  if (typeof token !== "string" || !email) {
    redirect("/sign-in?error=INVALID_TOKEN");
  }
  const user = await getCurrentUser();
  const switching = user && user.email.toLowerCase() !== email.toLowerCase();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-title font-semibold">Confirm sign-in</h1>
      <p>
        Sign in as <b className="break-all">{email}</b>
      </p>
      {switching ? (
        <div role="alert" className="flex flex-col gap-2 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-danger">
          <p>
            You are signed in as <b className="break-all">{user.email}</b>. Continuing
            switches to the account above.
          </p>
          <Link className="inline-flex min-h-11 items-center underline" href="/applications">
            Stay signed in as I am
          </Link>
        </div>
      ) : null}
      <p>Continue only if you asked for this link.</p>
      <ConfirmForm token={token} />
    </div>
  );
}

export default function ConfirmPage({ searchParams }: PageProps<"/sign-in/confirm">) {
  return (
    <>
      <AppBar />
      <main>
        <Suspense fallback={<PlaceholderRows />}>
          <Confirm searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
