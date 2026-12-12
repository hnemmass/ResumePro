/** Runs once when the server starts, so a missing variable fails at once. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { parseEnv } = await import("./lib/env");
  parseEnv(process.env);
}
