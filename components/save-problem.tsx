import { Button } from "@/components/ui/button";
import type { SaveState } from "@/lib/profile/autosave";

/** Why autosaved text is not stored, and the way out of it. */
export function SaveProblem({
  save,
  onRetry,
}: {
  save: SaveState;
  onRetry: () => void;
}) {
  if (!save.error) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
    >
      <p>
        <strong>Not saved.</strong> {save.error}
        {save.status === "conflict" ? " Copy anything you typed since first." : null}
      </p>
      {save.problem === "signed-out" ? (
        <a href="/sign-in" target="_blank" rel="noopener" className="underline">
          Sign in
        </a>
      ) : null}
      {save.status === "conflict" ? (
        <Button type="button" variant="outline" onClick={() => window.location.reload()}>
          Reload
        </Button>
      ) : (
        <Button type="button" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
