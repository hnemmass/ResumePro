const STEPS = ["Profile", "Job", "Review", "Export"] as const;

export type Step = (typeof STEPS)[number];

/** Where the person is on the way to a PDF. Stays at the foot of the screen. */
export function StepBar({ current }: { current: Step }) {
  const now = STEPS.indexOf(current);

  return (
    <nav aria-label="Steps" className="sticky bottom-0 border-t bg-card px-4 py-3 split:px-6">
      <ol className="flex gap-1 split:gap-6">
        {STEPS.map((step, index) => (
          <li
            key={step}
            aria-current={index === now ? "step" : undefined}
            className={`min-w-0 flex-1 border-t-4 pt-1 text-sm split:min-w-24 split:flex-none ${
              index === now
                ? "border-foreground font-semibold"
                : `text-muted-foreground ${index < now ? "border-primary" : "border-border"}`
            }`}
          >
            {step}
          </li>
        ))}
      </ol>
    </nav>
  );
}
