/**
 * Prisma drops an `undefined` filter, which would match every user's rows.
 * Call this before any query scoped by an id.
 */
export function requireId(name: string, value: string): string {
  if (typeof value !== "string" || value === "") {
    throw new Error(`${name} is required`);
  }
  return value;
}
