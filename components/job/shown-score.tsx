type Props = {
  /** How many the version was saved with. Null for one made before scores. */
  requirements: number | null;
  /** Null when there is nothing to score. */
  score: number | null;
};

export function ShownScore({ requirements, score }: Props) {
  if (score === null) {
    return (
      <p className="text-sm text-muted-foreground">
        {requirements === null
          ? "This version was tailored before scores. Tailor again to see one."
          : "No score for this version. Analyse the job again, then tailor again."}
      </p>
    );
  }
  return (
    <div>
      <p aria-live="polite" aria-atomic="true" className="font-semibold">
        Shown clearly: {score}%
      </p>
      <p className="text-sm text-muted-foreground">
        How much of what the post asks for a reader would see in this resume.
        Must-haves count double. It isn&apos;t an employer&apos;s or a
        screening system&apos;s score.
      </p>
    </div>
  );
}
