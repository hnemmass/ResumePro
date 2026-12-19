/** The resume's content with its text made printable by the font. */

import type { ResumeContent } from "@/lib/profile/resume";
import { printable } from "./fonts";

export function printableContent({
  name,
  contact,
  sections,
}: ResumeContent): ResumeContent {
  return {
    name: printable(name),
    contact: contact.map(printable),
    sections: sections.map((section) => ({
      title: section.title,
      text: printable(section.text),
      entries: section.entries.map((entry) => ({
        id: entry.id,
        heading: printable(entry.heading),
        detail: printable(entry.detail),
        dates: printable(entry.dates),
        bullets: entry.bullets.map(({ id, text }) => ({ id, text: printable(text) })),
      })),
    })),
  };
}

export function allText({ name, contact, sections }: ResumeContent): string[] {
  return [
    name,
    ...contact,
    ...sections.flatMap(({ title, text, entries }) => [
      title.toUpperCase(),
      text,
      ...entries.flatMap(({ heading, detail, dates, bullets }) => [
        heading,
        detail,
        dates,
        ...bullets.map((bullet) => bullet.text),
      ]),
    ]),
  ];
}
