"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type ResumeContent, type ResumeEntry, resumeContent } from "@/lib/profile/resume";
import type { Profile } from "@/lib/profile/schema";
import type { PageMark } from "@/lib/tailoring/marks";
import "@/templates/fonts/preview.css";

/** A4 in points, so the lines break where they would on paper. */
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 48;
const TEXT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const TEXT_HEIGHT = PAGE_HEIGHT - 2 * MARGIN;
/** From the start of one page's text to the start of the next. */
const PAGE_STEP = TEXT_WIDTH + MARGIN;

type Marks = {
  marks?: ReadonlyMap<string, PageMark>;
  /** Opens a change's note from its number on the page. */
  onMark?: (changeId: string) => void;
};

/**
 * A change's number, then the line as it would change: what goes struck
 * through in soft red, what comes underlined. The number is drawn from an
 * attribute, so the line's own text stays as it would print.
 */
function Marked({ text, mark, onMark }: { text: string; mark: PageMark | undefined } & Pick<Marks, "onMark">) {
  if (!mark) return <>{text}</>;
  return (
    <>
      <button
        type="button"
        // The numbered list beside the page is the way in for the keyboard.
        tabIndex={-1}
        aria-label={`See change ${mark.number}`}
        data-number={mark.number}
        className="relative mr-1 inline-flex size-[15px] -translate-y-px items-center justify-center rounded-full border border-foreground align-middle font-sans text-[8px] leading-none font-semibold tabular-nums before:content-[attr(data-number)] after:absolute after:inset-y-0 after:-inset-x-2 after:content-['']"
        onClick={() => onMark?.(mark.changeId)}
      />
      {mark.pending ? (
        <>
          <del className="bg-removed-background text-removed">{text}</del>
          {mark.after !== null ? (
            <>
              {" "}
              <ins className="bg-accent decoration-primary decoration-1">{mark.after}</ins>
            </>
          ) : null}
        </>
      ) : (
        text
      )}
    </>
  );
}

function Entry({ heading, detail, dates, bullets, marks, onMark }: ResumeEntry & Marks) {
  return (
    <div className="mt-1">
      <p className="break-inside-avoid">
        <b>
          {heading}
          {heading && detail ? "," : null}
        </b>
        {heading && detail ? " " : null}
        {detail}
        {dates ? <span className="block italic">{dates}</span> : null}
      </p>
      {bullets.length ? (
        <ul className="list-disc pl-4">
          {bullets.map((bullet) => (
            <li key={bullet.id}>
              <Marked text={bullet.text} mark={marks?.get(bullet.id)} onMark={onMark} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ResumeText({ name, contact, sections, marks, onMark }: ResumeContent & Marks) {
  if (!name && !contact.length && !sections.length) {
    return <p>Your resume appears here as you type.</p>;
  }

  return (
    <>
      {name ? <p className="text-[20px] font-bold">{name}</p> : null}
      <p>{contact.join(" · ")}</p>
      {sections.map((section) => (
        <div key={section.title}>
          <p className="mt-3 mb-1 break-after-avoid border-b border-foreground font-bold tracking-wide uppercase">
            {section.title}
          </p>
          {section.text ? (
            <p className="whitespace-pre-line">
              <Marked
                text={section.text}
                mark={section.textId ? marks?.get(section.textId) : undefined}
                onMark={onMark}
              />
            </p>
          ) : null}
          {section.entries.map((entry) => (
            <Entry key={entry.id} {...entry} marks={marks} onMark={onMark} />
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * The text runs in page-sized columns; each sheet is a window onto one of them,
 * so the browser does the page breaking.
 */
// Memoised, or deferring its profile would not spare any work.
export const ResumePreview = memo(function ResumePreview({
  profile,
  large = false,
  marks,
  onMark,
}: {
  profile: Profile;
  /** Where the page is the main thing on screen, not a side column. */
  large?: boolean;
} & Marks) {
  const content = resumeContent(profile);
  const frame = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  // Unknown until measured in the browser.
  const [scale, setScale] = useState<number>();

  const measure = useCallback(() => {
    // Zero while the preview is switched off: keep the last measurement.
    if (!frame.current?.clientWidth || !flow.current) return;
    setScale(frame.current.clientWidth / PAGE_WIDTH);
    setPages(
      Math.max(1, Math.round((flow.current.scrollWidth + MARGIN) / PAGE_STEP)),
    );
  }, []);

  useLayoutEffect(measure);

  useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (frame.current) observer.observe(frame.current);
    // The font arriving can change the number of pages, but not the frame.
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [measure]);

  return (
    <div ref={frame} className={`mx-auto flex w-full flex-col gap-4 ${large ? "max-w-[680px]" : "max-w-[372px]"}`}>
      {Array.from({ length: pages }, (_, page) => (
        <div
          key={page}
          data-testid="sheet"
          aria-hidden={page > 0 || undefined}
          className="relative aspect-[595/842] w-full overflow-hidden border bg-card"
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{
              width: PAGE_WIDTH,
              height: PAGE_HEIGHT,
              padding: MARGIN,
              transform: `scale(${scale ?? 1})`,
              visibility: scale ? undefined : "hidden",
            }}
          >
            <div className="overflow-hidden" style={{ width: TEXT_WIDTH, height: TEXT_HEIGHT }}>
              <div
                ref={page === 0 ? flow : undefined}
                className="text-[11px] leading-[1.45] wrap-anywhere"
                style={{
                  width: TEXT_WIDTH,
                  height: TEXT_HEIGHT,
                  columnWidth: TEXT_WIDTH,
                  columnGap: MARGIN,
                  columnFill: "auto",
                  fontFamily: "'Resume Gelasio', Georgia, serif",
                  transform: `translateX(-${page * PAGE_STEP}px)`,
                }}
              >
                <ResumeText {...content} marks={marks} onMark={onMark} />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});
