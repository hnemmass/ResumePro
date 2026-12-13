"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { authClient } from "./auth-client";

const TOO_MANY = "Too many tries. Wait a minute and try again.";
const SEND_FAILED = "We couldn't send the email. Try again.";
const GOOGLE_FAILED = "Google sign-in didn't start. Try again.";

type Status = "idle" | "sending" | "sent";

export function SignInForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const confirmation = useRef<HTMLParagraphElement>(null);

  // Moves focus to the result, since the button that had it is gone.
  useLayoutEffect(() => {
    if (status === "sent") confirmation.current?.focus();
  }, [status]);
  // Routes are kept alive, so start over on the next visit.
  useLayoutEffect(() => () => setStatus("idle"), []);

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setError(null);
    try {
      const result = await authClient.signIn.magicLink({ email });
      if (!result.error) return setStatus("sent");
      setError(result.error.status === 429 ? TOO_MANY : SEND_FAILED);
    } catch {
      setError(SEND_FAILED);
    }
    setStatus("idle");
  }

  async function continueWithGoogle() {
    setError(null);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/applications",
        errorCallbackURL: "/sign-in",
      });
      if (result.error) setError(GOOGLE_FAILED);
    } catch {
      setError(GOOGLE_FAILED);
    }
  }

  const sent = status === "sent";

  return (
    <div className="flex flex-col gap-4">
      {/* Stays mounted, so screen readers announce the text when it arrives. */}
      <p role="status" tabIndex={-1} ref={confirmation} className={sent ? "" : "sr-only"}>
        {sent ? (
          <>
            Check your inbox. We sent a sign-in link to{" "}
            <b className="break-all">{email}</b>. It works once and expires in 5 minutes.
          </>
        ) : null}
      </p>
      {sent ? (
        <Button type="button" variant="outline" onClick={() => setStatus("idle")}>
          Use a different email
        </Button>
      ) : (
        <>
          {googleEnabled ? (
            <Button
              type="button"
              variant="outline"
              onClick={continueWithGoogle}
              disabled={!hydrated}
            >
              Continue with Google
            </Button>
          ) : null}
          <form className="flex flex-col gap-4" onSubmit={sendLink}>
            <div className="flex flex-col gap-1">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <Button
              type="submit"
              disabled={!hydrated || status === "sending"}
              focusableWhenDisabled
            >
              {status === "sending" ? "Sending" : "Email me a link"}
            </Button>
          </form>
          {error ? (
            <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
              {error}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            No password. The link signs you in.
          </p>
        </>
      )}
    </div>
  );
}
