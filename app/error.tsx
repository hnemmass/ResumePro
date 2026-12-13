"use client";

import { Button } from "@/components/ui/button";

/** The error itself is not shown: it is logged on the server. */
export default function ErrorScreen({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-title font-semibold">Something went wrong</h1>
      <p>Your data is safe. Try again in a moment.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
