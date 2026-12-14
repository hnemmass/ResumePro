"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { requestImport } from "@/lib/profile/import-request";
import type { Profile } from "@/lib/profile/schema";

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

function Reading({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <progress aria-label="Reading your resume" className="h-2 w-full accent-primary" />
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

/** Fills the profile from a resume or a LinkedIn export. */
export function ImportCard({ disabled, ...options }: Options & { disabled: boolean }) {
  const card = useRef<HTMLElement>(null);
  const { state, notImported, takeFocus, read, choose, keep, cancel } = useImport(options, card);
  const input = useRef<HTMLInputElement>(null);
  const title = useId();
  const busy = state.step === "asking" || state.step === "reading";

  return (
    <section ref={card} aria-labelledby={title}className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <h2 id={title} className="sr-only">
        Import a resume
      </h2>
      <p className="text-sm">
        Have a resume or LinkedIn PDF? It&apos;s sent to Anthropic to be read, and we don&apos;t
        keep the file.
      </p>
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
      <p aria-live="polite" className="text-sm empty:absolute">
        {state.step === "done" ? doneMessage(notImported.length) : MESSAGES[state.step]}
      </p>
      {state.step === "failed" ? (
        <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
          {state.error}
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
      {state.step === "reading" ? <Reading onCancel={cancel} /> : null}
      <NotImported lines={notImported} />
      {busy ? null : (
        <Button
          type="button"
          variant="outline"
          className="self-start"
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
    </section>
  );
}
