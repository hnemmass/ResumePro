"use client";

import { useId, useRef, useState, type DragEvent, type RefObject } from "react";
import { EstimatedProgress } from "@/components/estimated-progress";
import { Button } from "@/components/ui/button";
import { requestImport } from "@/lib/profile/import-request";
import type { Profile } from "@/lib/profile/schema";

/** A guess, not measured: it only sets how fast the estimate rises. */
const USUAL_READ_MS = 30_000;

const STAGES = [
  { from: 0, text: "Sending the file" },
  { from: 15, text: "Finding your jobs and skills" },
  { from: 70, text: "Filling in your profile" },
] as const;

type State =
  | { step: "idle" }
  | { step: "kept" }
  | { step: "asking"; file: File }
  | { step: "reading" }
  | { step: "done" }
  | { step: "cancelled" }
  | { step: "failed"; error: string };

const UNSAVED =
  "Your profile isn't saved, so nothing was imported. See the message above, then try again.";

type Options = {
  ownerId: string;
  /** Stores what is on screen first; false means an import could not be saved. */
  prepare: () => Promise<boolean>;
  /** Whether there is anything in the profile that an import would replace. */
  hasContent: boolean;
  onImported: (profile: Profile) => void;
  onReadingChange: (reading: boolean) => void;
};

/** False once the user has moved to something else on the page. */
function focusIsFree(card: HTMLElement | null): boolean {
  const { activeElement, body } = document;
  return activeElement === body || Boolean(card?.contains(activeElement));
}

function useImport(
  { ownerId, prepare, hasContent, onImported, onReadingChange }: Options,
  card: RefObject<HTMLElement | null>,
) {
  const [state, setState] = useState<State>({ step: "idle" });
  const [takeFocus, setTakeFocus] = useState(true);
  // Kept through later tries: it is the only record of what was left out.
  const [notImported, setNotImported] = useState<string[]>([]);
  const running = useRef<AbortController | null>(null);

  async function read(file: File) {
    const controller = new AbortController();
    running.current = controller;
    setTakeFocus(true);
    setState({ step: "reading" });
    onReadingChange(true);
    const result = (await prepare())
      ? await requestImport(file, ownerId, controller.signal)
      : ({ status: "failed", error: UNSAVED } as const);
    setTakeFocus(focusIsFree(card.current));
    onReadingChange(false);

    if (result.status === "cancelled") return setState({ step: "cancelled" });
    if (result.status === "failed") return setState({ step: "failed", error: result.error });
    onImported(result.data.profile);
    setNotImported(result.data.notImported);
    setState({ step: "done" });
  }

  return {
    state,
    notImported,
    takeFocus,
    read,
    choose: (file: File) => (hasContent ? setState({ step: "asking", file }) : void read(file)),
    keep: () => setState({ step: "kept" }),
    cancel: () => running.current?.abort(),
  };
}

type ReplaceProps = {
  name: string;
  disabled: boolean;
  onReplace: () => void;
  onKeep: () => void;
};

function Replace({ name, disabled, onReplace, onKeep }: ReplaceProps) {
  const question = useId();

  return (
    <div role="group" aria-labelledby={question} className="flex flex-col items-start gap-2">
      <p id={question} className="wrap-anywhere text-sm">
        Replace your whole profile with what&apos;s in {name}?
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={disabled} onClick={onReplace}>
          Replace profile
        </Button>
        <Button type="button" variant="outline" autoFocus onClick={onKeep}>
          Keep mine
        </Button>
      </div>
    </div>
  );
}

function Reading({ centred, onCancel }: { centred: boolean; onCancel: () => void }) {
  return (
    <div className={`flex w-full flex-col gap-2 ${centred ? "items-center" : "items-start"}`}>
      <EstimatedProgress label="Reading your resume" expectedMs={USUAL_READ_MS} stages={STAGES} />
      <Button type="button" variant="outline" autoFocus onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

function NotImported({ lines }: { lines: string[] }) {
  if (!lines.length) return null;

  return (
    <div className="flex flex-col gap-1 text-sm">
      <h3 className="font-semibold">Not imported</h3>
      <p>Some didn&apos;t fit a field, and some were only partly copied. Add what&apos;s missing.</p>
      <ul className="list-disc pl-5">
        {lines.map((line, index) => (
          <li key={index} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The list itself is not announced, so the result says there is one. */
function doneMessage(leftOut: number): string {
  const items = leftOut === 1 ? "1 item wasn't" : `${leftOut} items weren't`;
  const note = leftOut ? `${items} fully copied; see Not imported. ` : "";
  return `Imported. ${note}Check every field before you use it.`;
}

const MESSAGES: Partial<Record<State["step"], string>> = {
  reading: "Reading your resume. This can take a minute.",
  // A call that had started is finished and counted.
  cancelled: "Import cancelled. It may still count as one of your 5 a day.",
};

type CardProps = Options & {
  disabled: boolean;
  /** The first screen of a new profile: the card is all of it, and takes a drop. */
  start: boolean;
};

/** Fills the profile from a resume or a LinkedIn export. */
export function ImportCard({ disabled, start, ...options }: CardProps) {
  const card = useRef<HTMLElement>(null);
  const { state, notImported, takeFocus, read, choose, keep, cancel } = useImport(options, card);
  const input = useRef<HTMLInputElement>(null);
  const title = useId();
  const busy = state.step === "asking" || state.step === "reading";

  // Always claimed, or a file dropped at a bad moment would open in the tab.
  const dragged = (event: DragEvent) => event.preventDefault();
  const dropped = (event: DragEvent) => {
    event.preventDefault();
    const [file] = event.dataTransfer.files;
    if (file && !disabled && !busy) choose(file);
  };

  return (
    <section
      ref={card}
      aria-labelledby={title}
      onDragOver={start ? dragged : undefined}
      onDrop={start ? dropped : undefined}
      className={`flex flex-col gap-3 rounded-lg ${
        start
          ? "items-center border-2 border-dashed border-primary/50 bg-tint px-6 py-12 text-center"
          : "border border-primary/15 bg-tint p-4"
      }`}
    >
      <h2 id={title} className="sr-only">
        Import a resume
      </h2>
      {start ? (
        state.step === "reading" ? null : (
          <p>Drop a resume or LinkedIn PDF here</p>
        )
      ) : (
        <p className="text-sm">
          Have a resume or LinkedIn PDF? It&apos;s sent to Anthropic to be read, and we don&apos;t
          keep the file.
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Resume PDF"
        className="hidden"
        disabled={disabled || busy}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          // Cleared, so that the same file can be picked again.
          event.target.value = "";
          if (file) choose(file);
        }}
      />
      <p
        aria-live="polite"
        // On the first screen the heading already shows it.
        className={start && state.step === "reading" ? "sr-only" : "text-sm empty:absolute"}
      >
        {state.step === "done" ? doneMessage(notImported.length) : MESSAGES[state.step]}
      </p>
      {state.step === "failed" ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
          {start ? " You can also type it in instead." : null}
        </p>
      ) : null}
      {state.step === "asking" ? (
        <Replace
          name={state.file.name}
          disabled={disabled}
          onReplace={() => void read(state.file)}
          onKeep={keep}
        />
      ) : null}
      {state.step === "reading" ? <Reading centred={start} onCancel={cancel} /> : null}
      <NotImported lines={notImported} />
      {busy ? null : (
        <Button
          type="button"
          variant={start ? "default" : "outline"}
          className={start ? undefined : "self-start"}
          disabled={disabled}
          // So that focus can land here after a save conflict.
          focusableWhenDisabled
          // Focus comes back here once the question or the reading is over.
          autoFocus={(state.step !== "idle" && takeFocus) || undefined}
          onClick={() => input.current?.click()}
        >
          Upload PDF
        </Button>
      )}
      {start && state.step !== "reading" ? (
        <p className="text-sm text-muted-foreground">
          It&apos;s sent to Anthropic to be read, and we don&apos;t keep the file.
        </p>
      ) : null}
    </section>
  );
}
