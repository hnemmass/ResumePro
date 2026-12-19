import type { ApplicationStatus } from "@/lib/generated/prisma/enums";

/** What the person calls each one, in the order an application moves. */
export const STATUS_NAMES: Record<ApplicationStatus, string> = {
  DRAFT: "Draft",
  APPLIED: "Applied",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  CLOSED: "Closed",
};
