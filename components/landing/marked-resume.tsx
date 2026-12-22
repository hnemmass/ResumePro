import type { ReactNode } from "react";
import "@/templates/fonts/preview.css";
import {
  SAMPLE_PROFILE,
  acceptedChange,
  type SampleLine,
} from "@/lib/landing/sample";

const HEADING =
  "mt-5 mb-1.5 border-b border-foreground font-bold tracking-wide uppercase";
const NUMBER =
  "absolute top-0 flex size-7 items-center justify-center rounded-full bg-primary font-sans text-sm font-semibold text-primary-foreground";

/** A profile line as it ends up on the page: unchanged, or marked with its change. */
function Line({ line, inList = false }: { line: SampleLine; inList?: boolean }) {
  const text = SAMPLE_PROFILE.lines[line];
  const change = acceptedChange(line);
  if (!change) return <>{text}</>;

  return (
    <>
      {/* Lined up in the left margin, whatever the indent. */}
      <span aria-hidden className={`${NUMBER} ${inList ? "-left-14" : "-left-10"}`}>
        {change.number}
      </span>
      <span className="sr-only">Change {change.number}: </span>
      <del className="bg-removed-background text-removed">
        <span className="sr-only">Removed: </span>
        {text}
      </del>{" "}
      <ins className="bg-accent decoration-primary decoration-2">
        <span className="sr-only">Added: </span>
        {change.after}
      </ins>
    </>
  );
}

function Marked({ as: Tag = "p", children }: { as?: "p" | "li"; children: ReactNode }) {
  return <Tag className="relative">{children}</Tag>;
}

/** Sam's tailored page, with each accepted change numbered where it falls. */
export function MarkedResume() {
  return (
    <figure aria-labelledby="sample-resume" className="flex flex-col gap-3 wrap-anywhere">
      <div
        className="rounded-lg border bg-card py-6 pr-4 pl-12 text-sm split:py-10 split:pr-10 split:pl-14"
        style={{ fontFamily: "'Resume Gelasio', Georgia, serif" }}
      >
        <p className="text-title font-bold">{SAMPLE_PROFILE.name}</p>
        <p>{SAMPLE_PROFILE.contact}</p>
        <h4 className={HEADING}>Summary</h4>
        <Marked>
          <Line line="summary" />
        </Marked>
        <h4 className={HEADING}>Experience</h4>
        <p className="font-bold">{SAMPLE_PROFILE.role}</p>
        <ul className="flex list-disc flex-col gap-2 py-1 pl-4">
          {(["releases", "notes", "calendar"] as const).map((line) => (
            <Marked key={line} as="li">
              <Line line={line} inList />
            </Marked>
          ))}
        </ul>
        <h4 className={HEADING}>Skills</h4>
        <Marked>
          <Line line="skills" />
        </Marked>
      </div>
      <figcaption id="sample-resume" className="text-sm text-muted-foreground">
        Sample resume. Accepted changes are numbered on the page. Change 4 was
        rejected, so that line stays as Sam wrote it.
      </figcaption>
    </figure>
  );
}
