/** Turns what is typed in the editor's fields into profile values. */

import { MAX_ENTRIES, MAX_LINK, type Profile } from "./schema";

export function splitDate(value: string | undefined): { year: string; month: string } {
  const [year = "", month = ""] = (value ?? "").split("-");
  return { year, month };
}

/** No date until the year is complete: a half-typed one must not be stored. */
export function joinDate(year: string, month: string): string | undefined {
  const digits = year.trim();
  if (!/^\d{4}$/.test(digits)) return undefined;
  return month ? `${digits}-${month}` : digits;
}

/**
 * What an edit does to the stored date. `null` while it is unfinished, so a
 * saved date is only removed when both fields are cleared.
 */
export function dateChange(year: string, month: string): { value: string | undefined } | null {
  const value = joinDate(year, month);
  if (value) return { value };
  return year || month ? null : { value: undefined };
}

export function parseLinks(value: string): string[] {
  return value
    .split("\n")
    .map((link) => link.trim().slice(0, MAX_LINK))
    .filter(Boolean)
    .slice(0, MAX_ENTRIES);
}

/** Nothing typed into an entry or its bullets, so it can go without asking. */
export function isBlank(entry: object): boolean {
  return Object.entries(entry).every(([key, value]) => {
    if (key === "id") return true;
    if (Array.isArray(value)) return value.every(isBlank);
    return typeof value !== "string" || value === "";
  });
}

export function setSummary(profile: Profile, text: string, newId: string): Profile {
  const summary = text ? { id: profile.summary?.id ?? newId, text } : undefined;
  return { ...profile, summary };
}
