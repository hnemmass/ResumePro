"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * A plain form, so it works before scripts load. After that, a second press is
 * blocked: it would cancel the first one and then find the link already used.
 */
export function ConfirmForm({ token }: { token: string }) {
  const [pending, setPending] = useState(false);

  // The page can come back from the browser's history or React's kept routes.
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  useLayoutEffect(() => () => setPending(false), []);

  return (
    <form
      className="flex flex-col"
      action="/sign-in/confirm/verify"
      method="post"
      onSubmit={() => setPending(true)}
    >
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending} focusableWhenDisabled>
        {pending ? "Signing in" : "Sign in"}
      </Button>
    </form>
  );
}
