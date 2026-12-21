"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { changeAccessAction } from "./actions";

type Props = { userId: string; email: string; grantedByHand: boolean };

/** Grant, and revoke what was given by hand, for one person. */
export function AccessForms({ userId, email, grantedByHand }: Props) {
  const [state, change, pending] = useActionState(changeAccessAction, {});
  const hydrated = useHydrated();
  const busy = !hydrated || pending;
  const selectId = `length-${userId}`;

  return (
    <form action={change} className="flex w-full flex-col gap-2">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={selectId} className="text-sm">
            Give the paid plan
          </label>
          <select
            id={selectId}
            name="length"
            defaultValue="1"
            className="min-h-11 rounded-sm border bg-card px-2 text-base md:text-sm"
            disabled={busy}
          >
            <option value="1">for 1 month</option>
            <option value="3">for 3 months</option>
            <option value="none">with no end</option>
          </select>
        </div>
        <Button
          type="submit"
          name="intent"
          value="grant"
          variant="outline"
          className="min-h-11"
          disabled={busy}
        >
          Give it
          <span className="sr-only"> to {email}</span>
        </Button>
        {grantedByHand ? (
          <Button
            type="submit"
            name="intent"
            value="revoke"
            variant="outline"
            className="min-h-11 border-danger/40 text-danger"
            disabled={busy}
          >
            End the plan given by hand
            <span className="sr-only"> to {email}</span>
          </Button>
        ) : null}
      </div>
      {state.error && !pending ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <p role="status" className="text-sm font-semibold text-success empty:hidden">
        {state.message && !pending ? state.message : ""}
      </p>
    </form>
  );
}
