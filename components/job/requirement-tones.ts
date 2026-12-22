/** The word for each requirement state, with its colour beside it, never instead of it. */
export const STATUS = { met: "Met", missing: "Missing", unclear: "Unclear" } as const;

export const TONE = {
  met: { edge: "border-success/30 bg-success-soft/60", pill: "bg-success text-white" },
  unclear: { edge: "border-warning/30 bg-warning-soft/70", pill: "bg-warning text-white" },
  missing: { edge: "border-danger/30 bg-danger-soft/70", pill: "bg-danger text-white" },
} as const;

export const IMPORTANCE = { must: "must have", nice: "nice to have" } as const;
