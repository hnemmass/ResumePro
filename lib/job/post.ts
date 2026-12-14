/** A pasted job post. It is untrusted text. */

import { MAX_NAME } from "@/lib/profile/schema";

/** Shorter than this says too little about a job to analyse. */
export const MIN_POST = 200;
/** Well over a long post, so that one paste cannot cost much. */
export const MAX_POST = 20_000;

export type PostRead =
  | { ok: true; post: string }
  | { ok: false; problem: "too_short" | "too_long" };

/** The post as it is stored and sent, or why it cannot be. */
export function readPost(pasted: string): PostRead {
  const post = pasted
    .replaceAll("\u0000", "")
    .toWellFormed()
    .replace(/\r\n?/g, "\n")
    .trim();
  if (post.length < MIN_POST) return { ok: false, problem: "too_short" };
  if (post.length > MAX_POST) return { ok: false, problem: "too_long" };

  return { ok: true, post };
}

/** A title or company as it is stored: clean, and not too long. */
export const clipName = (value: string) =>
  value.replaceAll("\u0000", "").trim().slice(0, MAX_NAME).toWellFormed();

/** How a saved job is named on screen. */
export const jobName = ({ title, company }: { title: string; company: string }) =>
  [title, company].filter(Boolean).join(", ") || "Untitled job";
