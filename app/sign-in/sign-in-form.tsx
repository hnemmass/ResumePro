"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { authClient } from "./auth-client";
import { Turnstile } from "./turnstile";

const TOO_MANY = "Too many tries. Wait a minute and try again.";
const SEND_FAILED = "We couldn't send the email. Try again.";
const GOOGLE_FAILED = "Google sign-in didn't start. Try again.";
const CHECK_PENDING = "Wait for the check to finish, then try again.";
const CHECK_FAILED = "The check that you're not a bot failed. Try again.";
const CHECK_UNAVAILABLE =
  "We couldn't load the check that you're not a bot. Reload the page to try again.";

type Status = "idle" | "sending" | "sent";

function messageFor({ status, code }: { status: number; code?: string }): string {
  if (status === 429) return TOO_MANY;
  return code === "VERIFICATION_FAILED" ? CHECK_FAILED : SEND_FAILED;
}

type Props = {
  googleEnabled: boolean;
  /** Without one, there is no bot check: a developer's machine and the tests. */
  turnstileSiteKey: string | null;
};

export function SignInForm({ googleEnabled, turnstileSiteKey }: Props) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  // Each answer works once, so the widget is remounted after a try.
  const [attempt, setAttempt] = useState(0);
  const [checkBroken, setCheckBroken] = useState(false);
  const checkUnavailable = useCallback(() => setCheckBroken(true), []);
  // An answer means the check works, whatever was said about it before.
  const takeToken = useCallback((next: string | null) => {
    setToken(next);
    if (!next) return;
    setCheckBroken(false);
    setError((shown) => (shown === CHECK_PENDING ? null : shown));
  }, []);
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
    // With a broken check, what is already on screen says why.
    if (turnstileSiteKey && !token) {
      return setError(checkBroken ? null : CHECK_PENDING);
    }
    setStatus("sending");
    setError(null);
    try {
      const result = await authClient.signIn.magicLink({
        email,
        fetchOptions: { headers: token ? { "x-captcha-response": token } : {} },
      });
      if (!result.error) return setStatus("sent");
      setError(messageFor(result.error));
    } catch {
      setError(SEND_FAILED);
    }
    setAttempt((count) => count + 1);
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
  const otherWay = googleEnabled ? " Or continue with Google." : "";
  const shown = checkBroken ? `${CHECK_UNAVAILABLE}${otherWay}` : error;

  return (
    <div className="flex flex-col gap-4">
      {/* Stays mounted, so screen readers announce the text when it arrives. */}
      <p
        role="status"
        tabIndex={-1}
        ref={confirmation}
        className={sent ? "rounded-md bg-success-soft px-3 py-2 text-success" : "sr-only"}
      >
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
            {turnstileSiteKey ? (
              <Turnstile
                key={attempt}
                siteKey={turnstileSiteKey}
                onToken={takeToken}
                onUnavailable={checkUnavailable}
              />
            ) : null}
            <Button
              type="submit"
              disabled={!hydrated || status === "sending"}
              focusableWhenDisabled
            >
              {status === "sending" ? "Sending" : "Email me a link"}
            </Button>
          </form>
          {shown ? (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              {shown}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            No password. The link signs you in.
            {turnstileSiteKey ? " Cloudflare checks that you're not a bot." : null}
          </p>
        </>
      )}
    </div>
  );
}
