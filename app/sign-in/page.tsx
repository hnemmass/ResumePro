import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { getCurrentUser } from "@/lib/auth/require-user";
import { signInErrorMessage } from "@/lib/auth/sign-in-error";
import { turnstileKeys } from "@/lib/auth/turnstile";
import { parseEnv } from "@/lib/env";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · ResumePro" };

async function SignIn({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { error, deleted } = await searchParams;
  const message = signInErrorMessage(error);
  // With an error to show, stay: a signed-in person may have used an old link.
  if (!message && (await getCurrentUser())) redirect("/applications");

  const env = parseEnv(process.env);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-title font-semibold">Sign in or sign up</h1>
      {deleted ? <p role="status">Your account was deleted.</p> : null}
      {message ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-danger">
          {message}
        </p>
      ) : null}
      <SignInForm
        googleEnabled={Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)}
        turnstileSiteKey={turnstileKeys(env)?.siteKey ?? null}
      />
    </div>
  );
}

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <AppBar />
      <main>
        <Suspense fallback={<PlaceholderRows />}>
          <SignIn searchParams={searchParams} />
        </Suspense>
        <p className="mx-auto w-full max-w-md px-4">
          <Link className="inline-flex min-h-11 items-center underline" href="/privacy">
            Privacy
          </Link>
        </p>
      </main>
    </>
  );
}
