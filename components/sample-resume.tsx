import "@/templates/fonts/preview.css";

const SOURCE = "Ran weekly releases for three teams.";
const AFTER = "Coordinated weekly releases for three teams.";

const HEADING = "mt-5 mb-1.5 border-b border-foreground font-bold tracking-wide uppercase";
const NUMBER =
  "flex shrink-0 items-center justify-center rounded-full bg-primary font-sans text-sm font-semibold text-primary-foreground";

/** A made-up person's page with one change on it, and the note that explains it. */
export function SampleResume() {
  return (
    <figure aria-labelledby="sample-resume" className="flex flex-col gap-3 wrap-anywhere">
      <div
        className="border bg-card py-6 pr-4 pl-12 text-sm split:py-10 split:pr-10 split:pl-14 split:text-base"
        style={{ fontFamily: "'Resume Gelasio', Georgia, serif" }}
      >
        <p className="text-title font-bold">Sam Rivera</p>
        <p id="sample-resume" className="font-sans text-sm text-muted-foreground">
          Sample resume
        </p>
        <p>sam@example.com · York</p>
        <h2 className={HEADING}>Summary</h2>
        <p>Project coordinator who plans releases and keeps teams on schedule.</p>
        <h2 className={HEADING}>Experience</h2>
        <p className="font-bold">Project coordinator, Northwind</p>
        <ul className="flex list-disc flex-col gap-2.5 py-1 pl-4">
          <li className="relative">
            <span aria-hidden className={`${NUMBER} absolute top-0 -left-14 size-7`}>
              1
            </span>
            <del className="bg-removed-background text-removed">
              <span className="sr-only">Removed: </span>
              {SOURCE}
            </del>{" "}
            <ins className="bg-accent decoration-primary decoration-2">
              <span className="sr-only">Added: </span>
              {AFTER}
            </ins>
          </li>
          <li>Kept the shared calendar.</li>
        </ul>
        <h2 className={HEADING}>Skills</h2>
        <p>Scheduling, release planning</p>
      </div>
      <figcaption className="flex gap-3 rounded-lg border bg-card p-3 text-sm">
        <span aria-hidden className={`${NUMBER} size-7`}>
          1
        </span>
        <div>
          <p className="font-semibold">
            <span className="sr-only">Change 1: </span>
            Bullet reworded
          </p>
          <p>Why: the post asks for release coordination.</p>
          <p className="text-muted-foreground">From your profile: “{SOURCE}”</p>
        </div>
      </figcaption>
    </figure>
  );
}
