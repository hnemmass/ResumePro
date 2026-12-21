"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { type AdminState, grantAccessAction, revokeAccessAction } from "./actions";

function Outcome({ state }: { state: AdminState }) {
  if (state.error) {
    return (
      <p role="alert" className="w-full rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
        {state.error}
      </p>
    );
  }
  return (
    <p role="status" className="w-full text-sm font-semibold text-success empty:hidden">
      {state.message ?? ""}
    </p>
  );
}

type Props = { userId: string; email: string; grantedByHand: boolean };

/** Grant, and revoke what was given by hand, for one person. */
export function AccessForms({ userId, email, grantedByHand }: Props) {
  const [granted, grant, granting] = useActionState(grantAccessAction, {});
  const [revoked, revoke, revoking] = useActionState(revokeAccessAction, {});
  const hydrated = useHydrated();
  const busy = !hydrated || granting || revoking;
  const selectId = `length-${userId}`;

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <form action={grant} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="userId" value={userId} />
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
          <Button type="submit" variant="outline" className="min-h-11" disabled={busy}>
            Give it
            <span className="sr-only"> to {email}</span>
          </Button>
        </form>
        {grantedByHand ? (
          <form action={revoke}>
            <input type="hidden" name="userId" value={userId} />
            <Button
              type="submit"
              variant="outline"
              className="min-h-11 border-danger/40 text-danger"
              disabled={busy}
            >
              End the plan given by hand
              <span className="sr-only"> to {email}</span>
            </Button>
          </form>
        ) : null}
      </div>
      <Outcome state={granting ? {} : granted} />
      <Outcome state={revoking ? {} : revoked} />
    </div>
  );
}
