import type { ReactNode } from "react";

const STEPS = ["Profile", "Job", "Review", "Export"] as const;

export type Step = (typeof STEPS)[number];

/**
 * Where the person is on the way to a PDF, with the one button that goes on.
 * Stays at the foot of the screen.
 */
export function StepBar({
  current,
  children,
}: {
  current: Step;
  children?: ReactNode;
}) {
  const now = STEPS.indexOf(current);

  return (
    <nav
      aria-label="Steps"
      className="sticky bottom-0 z-20 flex flex-wrap items-center gap-x-6 gap-y-2 border-t bg-tint px-4 py-3 split:px-6"
    >
      <ol className="mr-auto flex w-full gap-1 split:w-auto split:gap-6">
        {STEPS.map((step, index) => (
          <li
            key={step}
            aria-current={index === now ? "step" : undefined}
            className={`min-w-0 flex-1 border-t-4 pt-1 text-sm split:min-w-24 split:flex-none ${
              index === now
                ? "border-primary font-semibold text-primary"
                : index < now
                  ? "border-primary text-foreground"
                  : "border-border text-muted-foreground"
            }`}
          >
            {step}
            {index < now ? <span className="sr-only">, done</span> : null}
          </li>
        ))}
      </ol>
      {children}
    </nav>
  );
}
