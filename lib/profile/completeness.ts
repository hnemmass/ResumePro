import type { Profile } from "./schema";

/** In the order the profile screen shows them. */
const SECTIONS = [
  "contact",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "languages",
] as const;

export type SectionName = (typeof SECTIONS)[number];

const hasText = (value: string | undefined) => Boolean(value?.trim());

/** An entry that was added but left blank does not fill its section. */
const IS_FILLED: Record<SectionName, (profile: Profile) => boolean> = {
  contact: ({ contact }) => hasText(contact.fullName) && hasText(contact.email),
  summary: ({ summary }) => hasText(summary?.text),
  experience: ({ experience }) =>
    experience.some((job) => hasText(job.title) || hasText(job.company)),
  education: ({ education }) => education.some((entry) => hasText(entry.school)),
  skills: ({ skills }) => skills.some((skill) => hasText(skill.name)),
  projects: ({ projects }) => projects.some((project) => hasText(project.name)),
  certifications: ({ certifications }) =>
    certifications.some((certification) => hasText(certification.name)),
  languages: ({ languages }) => languages.some((language) => hasText(language.name)),
};

export function missingText(missing: readonly SectionName[]): string {
  return missing.length
    ? `Still missing: ${missing.join(", ")}`
    : "All sections filled in";
}

export function completeness(profile: Profile): {
  done: number;
  total: number;
  missing: SectionName[];
} {
  const missing = SECTIONS.filter((section) => !IS_FILLED[section](profile));

  return {
    done: SECTIONS.length - missing.length,
    total: SECTIONS.length,
    missing,
  };
}
