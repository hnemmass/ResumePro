import { z } from "zod";

/** The editor's fields stop at these lengths too. */
export const MAX_TEXT = 5000;
export const MAX_NAME = 200;
/** Shared links often carry long tracking text. */
export const MAX_LINK = 2000;
export const MAX_ENTRIES = 100;

const id = z.string().min(1).max(64);
/** Postgres rejects null bytes and half characters, which pasted text can hold. */
export const storable = z
  .string()
  .overwrite((value) => value.replaceAll("\u0000", "").toWellFormed());
const name = storable.max(MAX_NAME);
const text = storable.max(MAX_TEXT);
/** `2021` or `2021-03`: many resumes give no month, and none may be invented. */
export const partialDate = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/);
const list = <T extends z.ZodType>(item: T) =>
  z.array(item).max(MAX_ENTRIES).default([]);

const line = z.object({ id, text });

const experience = z.object({
  id,
  title: name,
  company: name,
  start: partialDate.optional(),
  end: partialDate.optional(),
  current: z.boolean().optional(),
  bullets: list(line),
});

const sections = z.object({
  version: z.literal(1),
  contact: z.object({
    fullName: name,
    email: name,
    phone: name.optional(),
    location: name.optional(),
    links: list(storable.max(MAX_LINK)),
  }),
  summary: line.optional(),
  experience: list(experience),
  education: list(
    z.object({
      id,
      school: name,
      qualification: name,
      start: partialDate.optional(),
      end: partialDate.optional(),
    }),
  ),
  skills: list(z.object({ id, name })),
  projects: list(z.object({ id, name, bullets: list(line) })),
  certifications: list(
    z.object({ id, name, issuer: name.optional(), date: partialDate.optional() }),
  ),
  languages: list(z.object({ id, name, level: name.optional() })),
});

/** Every id in a profile: what a claim made from it may point at. */
export function profileIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(profileIds);
  if (typeof value !== "object" || value === null) return [];

  return Object.entries(value).flatMap(([key, inner]) =>
    key === "id" && typeof inner === "string" ? [inner] : profileIds(inner),
  );
}

/** Each change in review points at a source id, so ids must be unique. */
export const profileSchema = sections.superRefine((profile, context) => {
  const ids = profileIds(profile);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Profile ids must be unique" });
  }
});

export type Profile = z.infer<typeof profileSchema>;
