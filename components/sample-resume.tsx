import "@/templates/fonts/preview.css";

const BEFORE = "Ran weekly releases.";
const AFTER = "Coordinated weekly releases for three teams.";
const SOURCE = "Ran weekly releases for three teams.";

/** A made-up person, to show how a change is marked on the page. */
export function SampleResume() {
  return (
    <figure
      aria-labelledby="sample-resume"
      className="border bg-card px-4 py-6 text-sm wrap-anywhere split:px-12 split:py-12"
      style={{ fontFamily: "'Resume Gelasio', Georgia, serif" }}
    >
      <p className="text-title font-bold">Sam Rivera</p>
      <p id="sample-resume" className="font-sans text-muted-foreground">
        Sample resume
      </p>
      <h2 className="mt-5 mb-1.5 border-b border-foreground font-bold tracking-wide uppercase">
        Experience
      </h2>
      <p className="font-bold">Project coordinator, Northwind</p>
      <ul className="flex list-disc flex-col gap-2.5 py-1 pl-4">
        <li>
          <del className="bg-removed-background text-removed">
            <span className="sr-only">Removed: </span>
            {BEFORE}
          </del>{" "}
          <ins className="bg-accent decoration-primary decoration-2">
            <span className="sr-only">Added: </span>
            {AFTER}
          </ins>
        </li>
        <li>Kept the shared calendar.</li>
      </ul>
      <figcaption className="mt-4 text-muted-foreground">
        From the profile: “{SOURCE}”
      </figcaption>
    </figure>
  );
}
