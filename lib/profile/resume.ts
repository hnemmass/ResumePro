/** What goes on the resume, in order. The preview and the PDF both draw this. */

import { formatDate, formatDateRange } from "./format";
import type { Profile } from "./schema";

export type ResumeBullet = { id: string; text: string };

export type ResumeEntry = {
  id: string;
  heading: string;
  detail: string;
  dates: string;
  bullets: ResumeBullet[];
};

export type ResumeSection = {
  title: string;
  text: string;
  /** The profile line the text came from, where it is one line: the summary. */
  textId?: string;
  entries: ResumeEntry[];
};

export type ResumeContent = {
  name: string;
  contact: string[];
  sections: ResumeSection[];
};

/** One line, however it was typed, so that the screen and the paper agree. */
const clean = (value: string | undefined) => value?.replace(/\s+/g, " ").trim() ?? "";

/** The summary alone keeps its line breaks. */
const cleanLines = (value: string | undefined) =>
  value?.replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n").replace(/[^\S\n]+/g, " ").trim() ?? "";

const filled = (values: (string | undefined)[]) => values.map(clean).filter(Boolean);

const bulletsOf = (bullets: ResumeBullet[]) =>
  bullets
    .map(({ id, text }) => ({ id, text: clean(text) }))
    .filter((bullet) => bullet.text);

/** An entry that was added and left blank is not printed. */
const printable = (entries: ResumeEntry[]) =>
  entries.filter(
    ({ heading, detail, dates, bullets }) => heading || detail || dates || bullets.length,
  );

const textSection = (title: string, text: string, textId?: string): ResumeSection => ({
  title,
  text,
  ...(textId ? { textId } : {}),
  entries: [],
});

const entrySection = (title: string, entries: ResumeEntry[]): ResumeSection => ({
  title,
  text: "",
  entries: printable(entries),
});

export function resumeContent(profile: Profile): ResumeContent {
  const { contact } = profile;

  const sections = [
    textSection("Summary", cleanLines(profile.summary?.text), profile.summary?.id),
    entrySection(
      "Experience",
      profile.experience.map((job) => ({
        id: job.id,
        heading: clean(job.title),
        detail: clean(job.company),
        dates: formatDateRange(job),
        bullets: bulletsOf(job.bullets),
      })),
    ),
    entrySection(
      "Education",
      profile.education.map((entry) => ({
        id: entry.id,
        heading: clean(entry.qualification),
        detail: clean(entry.school),
        dates: formatDateRange(entry),
        bullets: [],
      })),
    ),
    textSection("Skills", filled(profile.skills.map((skill) => skill.name)).join(", ")),
    entrySection(
      "Projects",
      profile.projects.map((project) => ({
        id: project.id,
        heading: clean(project.name),
        detail: "",
        dates: "",
        bullets: bulletsOf(project.bullets),
      })),
    ),
    entrySection(
      "Certifications",
      profile.certifications.map((certification) => ({
        id: certification.id,
        heading: clean(certification.name),
        detail: clean(certification.issuer),
        dates: certification.date ? formatDate(certification.date) : "",
        bullets: [],
      })),
    ),
    textSection(
      "Languages",
      profile.languages
        .filter((language) => clean(language.name))
        .map(({ name, level }) =>
          clean(level) ? `${clean(name)} (${clean(level)})` : clean(name),
        )
        .join(", "),
    ),
  ];

  return {
    name: clean(contact.fullName),
    contact: filled([contact.email, contact.phone, contact.location, ...contact.links]),
    sections: sections.filter((section) => section.text || section.entries.length),
  };
}
