/**
 * Answers while the server is up, for Docker's health check and an uptime
 * monitor. It never touches the database: a check every few seconds would keep
 * Neon's compute awake all month and use up its free hours.
 */
export function GET(): Response {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
