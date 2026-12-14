/**
 * Asks before the tab closes while a profile has unsaved text. Kept outside the
 * editor's effects: those stop when the screen is left, and the text may still
 * be unsaved then.
 */

const warnings = new Map<string, (event: Event) => void>();

export function setCloseWarning(
  ownerId: string,
  unsaved: boolean,
  target: EventTarget = window,
): void {
  const current = warnings.get(ownerId);
  if (current) target.removeEventListener("beforeunload", current);
  warnings.delete(ownerId);
  if (!unsaved) return;

  const prevent = (event: Event) => event.preventDefault();
  target.addEventListener("beforeunload", prevent);
  warnings.set(ownerId, prevent);
}

/** Another account's editor is gone for good, and can no longer be saved. */
export function dropOtherWarnings(ownerId: string, target: EventTarget = window): void {
  for (const other of [...warnings.keys()]) {
    // A key may name what is unfinished after the owner: "owner:import".
    if (other.split(":")[0] !== ownerId) setCloseWarning(other, false, target);
  }
}
