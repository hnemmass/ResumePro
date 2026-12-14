/** A pasted job post. It is untrusted text. */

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
