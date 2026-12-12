type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

/** Field names whose values may hold credentials or personal data. */
const SENSITIVE_KEY =
  /token|secret|password|authorization|cookie|url|link|email|resume|profile|content|jobpost/i;

function redact(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value !== "object" || value === null) return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      SENSITIVE_KEY.test(key) ? "[redacted]" : redact(inner),
    ]),
  );
}

function write(level: Level, message: string, fields: Fields = {}): void {
  const entry = {
    ...(redact(fields) as Fields),
    level,
    message,
    time: new Date().toISOString(),
  };
  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

export const log = {
  info: (message: string, fields?: Fields) => write("info", message, fields),
  warn: (message: string, fields?: Fields) => write("warn", message, fields),
  error: (message: string, fields?: Fields) => write("error", message, fields),
};
