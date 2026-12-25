"use client";

import { useActionState, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { deleteAccount } from "./actions";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccount, {});
  const [confirmation, setConfirmation] = useState("");
  const hydrated = useHydrated();

  // Routes are kept alive: without this the button stays armed on return.
  useLayoutEffect(() => () => setConfirmation(""), []);

  return (
    <details className="rounded-lg border border-danger/30 bg-danger-soft/40 px-4">
      {/* Closed until asked for, so the screen's one action stays signing out. */}
      <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-danger">
        Delete account and data
      </summary>
      <form action={action} className="flex flex-col gap-4 pb-4">
        <p className="text-sm">
          Removes your profile, jobs and resumes. This cannot be undone.
        </p>
        <p className="text-sm">
          A paid plan stops at once and is never charged again.
        </p>
        <p className="text-sm text-muted-foreground">
          We keep a record of usage without your name, and for a short time a
          scrambled form of your email, so that the daily limit still works.
        </p>
        <div className="flex flex-col gap-1">
          <Label htmlFor="confirmation">Type DELETE to confirm</Label>
          <Input
            id="confirmation"
            name="confirmation"
            autoComplete="off"
            disabled={!hydrated}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          className="min-h-11 self-start"
          disabled={pending || confirmation !== "DELETE"}
        >
          {pending ? "Deleting" : "Delete everything"}
        </Button>
        {state.error ? (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.error}
          </p>
        ) : null}
      </form>
    </details>
  );
}
