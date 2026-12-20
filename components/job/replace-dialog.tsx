"use client";

import type { Ref } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  ref: Ref<HTMLDialogElement>;
  onReplace: () => void;
};

/** Asked before new suggestions replace the choices and edits on this version. */
export function ReplaceDialog({ ref, onReplace }: Props) {
  return (
    <dialog
      ref={ref}
      aria-labelledby="replace-title"
      aria-describedby="replace-text"
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border bg-background p-6 text-foreground backdrop:bg-foreground/30"
    >
      {/* A dialog form closes the dialog with the pressed button's value. */}
      <form
        method="dialog"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          if (submitter?.getAttribute("value") === "replace") onReplace();
        }}
      >
        <h2 id="replace-title" className="font-semibold">
          Write new suggestions?
        </h2>
        <p id="replace-text">Your choices and edits on this version are replaced.</p>
        <div className="flex flex-wrap justify-end gap-2">
          {/* First, so a stray Enter keeps what is there. */}
          <Button type="submit" value="keep" variant="outline" className="min-h-11" autoFocus>
            Keep this version
          </Button>
          <Button type="submit" value="replace" className="min-h-11">
            Replace it
          </Button>
        </div>
      </form>
    </dialog>
  );
}
