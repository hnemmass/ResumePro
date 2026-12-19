"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { requestPdf } from "@/lib/tailoring/pdf-request";

/** Long enough for a slow browser to have taken the file. */
const KEEP_FILE_MS = 60_000;

type State =
  | { status: "idle" | "building" | "downloaded" }
  | { status: "failed"; error: string };

/** Hands the browser a file to save under `name`. */
function save(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FILE_MS);
}

export function DownloadPdf({ resumeId }: { resumeId: string }) {
  const hydrated = useHydrated();
  const [state, setState] = useState<State>({ status: "idle" });
  // Set at once, so a double press does not ask twice.
  const busy = useRef(false);
  const building = state.status === "building";

  async function download() {
    if (busy.current) return;
    busy.current = true;
    setState({ status: "building" });
    const result = await requestPdf(resumeId);
    busy.current = false;
    if (result.status === "failed") return setState(result);
    save(result.file, result.name);
    setState({ status: "downloaded" });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        className="min-h-11"
        disabled={!hydrated || building}
        focusableWhenDisabled={hydrated}
        onClick={download}
      >
        Download PDF
      </Button>
      <p role="status" className="text-sm">
        {building ? "Building your PDF…" : null}
        {state.status === "downloaded" ? "Your PDF has been downloaded." : null}
      </p>
      {state.status === "failed" ? (
        <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
