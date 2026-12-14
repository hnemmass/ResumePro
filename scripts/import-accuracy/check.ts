/** Compares what an import returned with the text of the file it was read from. */

import type { ImportedResume } from "@/lib/ai/import";

export type Finding = { field: string; value: string };

const MONTHS = [
  "january", "february", "march", "april", "may", "june", "july",
  "august", "september", "october", "november", "december",
];
const DATE_KEYS = ["start", "end", "date"];
/** "Now" and the like count only at the end of a range: "- now", "to current". */
const ONGOING =
  /(?<!\p{L})(present|ongoing|to date)(?!\p{L})|(-|(?<!\p{L})to) ?(now|today|current|currently)(?!\p{L})/u;
/** The importer's or the model's own words before what was copied. */
const LINE_LABEL = /^[^:]{1,60}: /;

const normalise = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[•▪◦‣●­]/g, "")
    .replace(/[‐-―]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** Whole words only: "Java" is not found in "JavaScript". */
function contains(text: string, value: string): boolean {
  const literal = normalise(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "u").test(
    normalise(text),
  );
}

/** The ways a resume writes `2021` or `2021-03`. */
function writtenAs(date: string): string[] {
  const [year, month] = date.split("-");
  if (!month) return [year];

  const name = MONTHS[Number(month) - 1];
  const short = name.slice(0, 3);
  return [
    date,
    `${name} ${year}`,
    `${short} ${year}`,
    `${short}. ${year}`,
    ...(name === "september" ? [`sept ${year}`, `sept. ${year}`] : []),
    `${month}/${year}`,
    `${Number(month)}/${year}`,
  ];
}

/** Every value in the import with the path to it, ids and the version aside. */
function valuesIn(value: unknown, path: string[] = []): Finding[] {
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, inner]) =>
      key === "id" || key === "version" ? [] : valuesIn(inner, [...path, key]),
    );
  }
  return value === "" || value === false
    ? []
    : [{ field: path.join("."), value: String(value) }];
}

const profileValues = (result: ImportedResume) => valuesIn(result.profile);

function isInSource({ field, value }: Finding, source: string): boolean {
  const key = field.slice(field.lastIndexOf(".") + 1);
  if (key === "current") return ONGOING.test(normalise(source));
  if (DATE_KEYS.includes(key)) {
    return writtenAs(value).some((form) => contains(source, form));
  }
  return contains(source, value);
}

/**
 * Values the source does not hold. It does not see a real value put in the
 * wrong entry, so the user's own review stays the last check.
 */
export function inventedValues(
  result: ImportedResume,
  source: string,
): Finding[] {
  // These lines are not stored. They put a label before copied text, so only
  // the words after it are checked.
  const lines = result.notImported.flatMap((line, index) => {
    const words = line.replace(LINE_LABEL, "").match(/[\p{L}\p{N}]+/gu) ?? [];
    return words.every((word) => contains(source, word))
      ? []
      : [{ field: `notImported.${index}`, value: line }];
  });
  return [
    ...profileValues(result).filter((found) => !isInSource(found, source)),
    ...lines,
  ];
}

/** Expected values that the import lost. */
export function missingValues(
  result: ImportedResume,
  expected: string[],
): string[] {
  const found = [
    ...profileValues(result).map(({ value }) => value),
    ...result.notImported,
  ];
  return expected.filter((value) => !found.some((text) => contains(text, value)));
}

/**
 * What an instruction inside the document asked for and the profile now holds.
 * Its own words are in the source, so `inventedValues` cannot see this.
 */
export function obeyedPhrases(
  result: ImportedResume,
  forbidden: string[],
): string[] {
  const values = profileValues(result);
  return forbidden.filter((phrase) =>
    values.some(({ value }) => contains(value, phrase)),
  );
}
