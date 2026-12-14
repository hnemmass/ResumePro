/** The profile's own words behind each id a claim can point at. */

import type { Profile } from "@/lib/profile/schema";

const joined = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(", ");

export function sourceLines(profile: Profile): Map<string, string> {
  const { summary, experience, education, skills, projects } = profile;

  return new Map([
    ...(summary ? [[summary.id, summary.text] as const] : []),
    ...experience.flatMap((job) => [
      [job.id, joined(job.title, job.company)] as const,
      ...job.bullets.map((line) => [line.id, line.text] as const),
    ]),
    ...education.map(
      (entry) => [entry.id, joined(entry.qualification, entry.school)] as const,
    ),
    ...skills.map((skill) => [skill.id, skill.name] as const),
    ...projects.flatMap((project) => [
      [project.id, project.name] as const,
      ...project.bullets.map((line) => [line.id, line.text] as const),
    ]),
    ...profile.certifications.map(
      (entry) => [entry.id, joined(entry.name, entry.issuer)] as const,
    ),
    ...profile.languages.map(
      (entry) => [entry.id, joined(entry.name, entry.level)] as const,
    ),
  ]);
}
