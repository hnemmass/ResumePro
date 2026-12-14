import { describe, expect, test } from "vitest";
import { dropOtherWarnings, setCloseWarning } from "@/lib/profile/close-warning";

/** Whether closing this window would be questioned. */
function warns(target: EventTarget) {
  const event = new Event("beforeunload", { cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("the warning before closing", () => {
  test("is on only while something is unsaved", () => {
    const target = new EventTarget();

    setCloseWarning("sam", true, target);
    expect(warns(target)).toBe(true);
    setCloseWarning("sam", false, target);

    expect(warns(target)).toBe(false);
  });

  test("drops another account's once a new account's editor opens", () => {
    const target = new EventTarget();
    setCloseWarning("sam", true, target);

    dropOtherWarnings("alex", target);

    expect(warns(target)).toBe(false);
  });

  test("keeps the account's own when its editor comes back", () => {
    const target = new EventTarget();
    setCloseWarning("sam", true, target);

    dropOtherWarnings("sam", target);

    expect(warns(target)).toBe(true);
    setCloseWarning("sam", false, target);
  });
});

describe("the warning while a resume is being read", () => {
  test("stays when its owner's editor comes back", () => {
    const target = new EventTarget();
    setCloseWarning("sam:import", true, target);

    dropOtherWarnings("sam", target);

    expect(warns(target)).toBe(true);
    setCloseWarning("sam:import", false, target);
  });

  test("is dropped when another account's editor opens", () => {
    const target = new EventTarget();
    setCloseWarning("sam:import", true, target);

    dropOtherWarnings("alex", target);

    expect(warns(target)).toBe(false);
  });
});
