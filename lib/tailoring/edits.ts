/**
 * The person's own edits to one tailored version. Only what they touched is
 * kept, and it is laid over the accept and reject decisions, so a later choice
 * does not erase it and the edit wins where both touch the same thing.
 */

import { z } from "zod";
import { sourceLines } from "@/lib/job/sources";
import {
  MAX_ENTRIES,
  MAX_LINK,
  MAX_NAME,
  MAX_TEXT,
  partialDate,
  storable,
  type Profile,
} from "@/lib/profile/schema";
import { factFlag } from "./fact-rules";

/** Far more than a person removes from a two-page resume. */
const MAX_REMOVED = 2000;

const SECTIONS = [
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "languages",
] as const;

const id = z.string().min(1).max(64);
const name = storable.max(MAX_NAME);
const text = storable.max(MAX_TEXT);
const date = partialDate.nullable();
const links = z.array(storable.max(MAX_LINK)).max(MAX_ENTRIES);

/** `null` clears an optional value. There is no id: that is never edited. */
const fields = z
  .object({
    title: name,
    company: name,
    school: name,
    qualification: name,
    name,
    issuer: name.nullable(),
    level: name.nullable(),
    text,
    start: date,
    end: date,
    date,
    current: z.boolean().nullable(),
  })
  .partial();

const line = z.object({ id, text });

const added = fields.extend({
  id,
  bullets: z.array(line).max(MAX_ENTRIES).optional(),
});

export const editsSchema = z.object({
  contact: z
    .object({
      fullName: name,
      email: name,
      phone: name.nullable(),
      location: name.nullable(),
      links,
    })
    .partial(),
  /** Empty text means the summary was removed. */
  summary: line.optional(),
  fields: z.record(id, fields),
  /** Keyed by section, or `bullets:` and the entry's id. */
  added: z.record(z.string().max(80), z.array(added).max(MAX_ENTRIES)),
  removed: z.array(id).max(MAX_REMOVED),
  order: z.record(z.string().max(80), z.array(id).max(MAX_ENTRIES)),
});

export type Edits = z.infer<typeof editsSchema>;

export const NO_EDITS: Edits = {
  contact: {},
  fields: {},
  added: {},
  removed: [],
  order: {},
};

type Item = { id: string; bullets?: { id: string; text: string }[] };
type Values = Record<string, unknown>;

export const bulletsKey = (entryId: string) => `bullets:${entryId}`;
const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `changes` laid over `item`; a `null` removes the value. */
function merged<T extends object>(item: T, changes: object | undefined): T {
  if (!changes) return item;
  const entries = Object.entries({ ...item, ...changes });
  return Object.fromEntries(entries.filter(([, value]) => value !== null)) as T;
}

/** What differs between two versions of one item, bullets aside. */
function difference(before: object, after: object): Values {
  const was = before as Values;
  const is = after as Values;
  const keys = [...new Set([...Object.keys(was), ...Object.keys(is)])];

  return Object.fromEntries(
    keys
      .filter((key) => key !== "id" && key !== "bullets")
      .filter((key) => !same(was[key], is[key]))
      .map((key) => [key, is[key] ?? null]),
  );
}

function applyList<T extends Item>(edits: Edits, key: string, items: T[]): T[] {
  const gone = new Set(edits.removed);
  const known = new Set(items.map((item) => item.id));
  const extra = (own(edits.added, key) ?? []).filter(
    (item) => !known.has(item.id),
  );
  const all = [...items, ...(extra as unknown as T[])]
    .filter((item) => !gone.has(item.id))
    .map((item) => {
      const next = merged(item, own(edits.fields, item.id));
      if (!next.bullets) return next;
      const bullets = applyList(edits, bulletsKey(next.id), next.bullets);
      return { ...next, bullets };
    });

  const order = own(edits.order, key);
  if (!order) return all;
  // Items the order does not know, say brought back by an undo, go last.
  const place = new Map(order.map((itemId, index) => [itemId, index]));
  const at = (item: T) => place.get(item.id) ?? order.length;
  return [...all].sort((a, b) => at(a) - at(b));
}

/** The tailored profile with the edits on it. Neither input is changed. */
export function applyEdits(base: Profile, edits: Edits): Profile {
  const { summary: baseSummary, ...rest } = base;
  const summary = edits.summary ?? baseSummary;

  return {
    ...rest,
    contact: merged(base.contact, edits.contact),
    ...(summary?.text && { summary }),
    experience: applyList(edits, "experience", base.experience),
    education: applyList(edits, "education", base.education),
    skills: applyList(edits, "skills", base.skills),
    projects: applyList(edits, "projects", base.projects),
    certifications: applyList(edits, "certifications", base.certifications),
    languages: applyList(edits, "languages", base.languages),
  };
}

type Added = Edits["added"][string];

/** Adds to `edits` what changed in one list, and in its entries' bullets. */
function recordList(
  edits: Edits,
  key: string,
  before: Item[],
  after: Item[],
): Edits {
  const was = new Map(before.map((item) => [item.id, item]));
  const now = new Set(after.map((item) => item.id));
  const mine = new Set((own(edits.added, key) ?? []).map((item) => item.id));
  let next = edits;

  const withAdded = (change: (items: Added) => Added) => {
    const items = change(own(next.added, key) ?? []);
    next = { ...next, added: { ...next.added, [key]: items } };
  };

  for (const { id } of before.filter((item) => !now.has(item.id))) {
    if (mine.has(id)) {
      withAdded((items) => items.filter((other) => other.id !== id));
    } else {
      next = { ...next, removed: [...next.removed, id] };
    }
  }

  for (const item of after) {
    const old = was.get(item.id);
    if (!old) {
      withAdded((items) => [...items, item as Added[number]]);
      continue;
    }
    const changes = difference(old, item);
    if (Object.keys(changes).length > 0) {
      if (mine.has(item.id)) {
        withAdded((items) =>
          items.map((other) =>
            other.id === item.id ? merged(other, changes) : other,
          ),
        );
      } else {
        const fields = { ...own(next.fields, item.id), ...changes };
        next = { ...next, fields: { ...next.fields, [item.id]: fields } };
      }
    }
    if (item.bullets) {
      const bullets = old.bullets ?? [];
      next = recordList(next, bulletsKey(item.id), bullets, item.bullets);
    }
  }

  const stayed = before.filter((item) => now.has(item.id)).map(({ id }) => id);
  const moved = after.filter((item) => was.has(item.id)).map(({ id }) => id);
  if (same(stayed, moved)) return next;
  const order = after.map(({ id }) => id);
  return { ...next, order: { ...next.order, [key]: order } };
}

/** Adds to `edits` what changed between what was shown and what is shown now. */
export function recordEdit(
  edits: Edits,
  before: Profile,
  after: Profile,
): Edits {
  const contact = difference(before.contact, after.contact);
  let next: Edits = Object.keys(contact).length
    ? { ...edits, contact: { ...edits.contact, ...contact } }
    : edits;

  if (before.summary?.text !== after.summary?.text) {
    const summary = after.summary ?? { id: before.summary!.id, text: "" };
    next = { ...next, summary };
  }
  for (const section of SECTIONS) {
    next = recordList(next, section, before[section], after[section]);
  }
  return next;
}

export type EditWarning = { id: string; text: string; flag: string };

/**
 * The free number and tool check on what the person wrote. It only warns. A
 * line is checked against its own job or project, anything new against the
 * whole profile.
 */
export function editWarnings(snapshot: Profile, edits: Edits): EditWarning[] {
  const lines = sourceLines(snapshot);
  const everything = [...lines.values()];
  const sourcesOf = new Map(
    [...snapshot.experience, ...snapshot.projects].flatMap((entry) => {
      const ids = [entry.id, ...entry.bullets.map((bullet) => bullet.id)];
      const sources = ids.map((lineId) => lines.get(lineId) ?? "");
      return ids.map((lineId) => [lineId, sources] as const);
    }),
  );
  // As it reads now, so that nothing removed again is warned about.
  const shown = applyEdits(snapshot, edits);
  const newSkills = new Set((own(edits.added, "skills") ?? []).map((s) => s.id));
  const edited = (lineId: string, key: "text" | "name") =>
    own(edits.fields, lineId)?.[key] !== undefined;

  const written = [
    ...(edits.summary && shown.summary ? [shown.summary] : []),
    ...[...shown.experience, ...shown.projects].flatMap((entry) =>
      entry.bullets.filter((b) => edited(b.id, "text") || !lines.has(b.id)),
    ),
    ...shown.skills
      .filter((skill) => newSkills.has(skill.id) || edited(skill.id, "name"))
      .map((skill) => ({ id: skill.id, text: skill.name })),
  ];

  return written.flatMap(({ id, text }) => {
    const flag = factFlag(text, sourcesOf.get(id) ?? everything);
    return flag ? [{ id, text, flag }] : [];
  });
}
