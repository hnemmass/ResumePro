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
    <form action={action} className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Delete account and data</h2>
      <p className="text-sm">
        Removes your profile, jobs and resumes. This cannot be undone.
      </p>
      <p className="text-sm text-muted-foreground">
        We keep a record of AI use without your name, and for a short time a scrambled form
        of your email, so that the daily limit still works.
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
        disabled={pending || confirmation !== "DELETE"}
      >
        {pending ? "Deleting" : "Delete everything"}
      </Button>
      {state.error ? (
        <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
