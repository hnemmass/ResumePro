/** Runs once when the server starts, so a missing variable fails at once. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { assertProductionEnv, parseEnv } = await import("./lib/env");
  const env = parseEnv(process.env);
  if (process.env.NODE_ENV === "production") assertProductionEnv(env);
}
