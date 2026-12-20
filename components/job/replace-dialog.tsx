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
        <div id="replace-text" className="flex flex-col gap-2">
          <p>Your choices and edits on this version are replaced.</p>
          <p className="text-sm text-muted-foreground">
            New suggestions send your profile, without contact details, and this post to
            Anthropic.
          </p>
        </div>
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
