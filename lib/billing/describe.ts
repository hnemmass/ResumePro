import type { PaidStatus } from "./access";

/** 21 Jan 2027, the same for every reader, as the server writes it. */
export function formatDay(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** How a plan reads on the account and upgrade screens. */
export function planLabel(status: PaidStatus, listed: boolean): string {
  if (listed) return "paid plan";
  if (!status.paid) return "free plan";
  return status.until ? `paid plan until ${formatDay(status.until)}` : "paid plan";
}
