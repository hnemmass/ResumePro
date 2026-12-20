import type { Profile } from "./schema";

const hasText = (value: string | undefined) => Boolean(value?.trim());

const count = (total: number, one: string, many = `${one}s`) =>
  total ? `${total} ${total === 1 ? one : many}` : "";

/** What a closed section says it holds. Entries that are still blank do not count. */
export function sectionStatus(profile: Profile) {
  const { contact, summary, experience, education, skills } = profile;
  const named = [contact.fullName, contact.location ?? ""].filter(hasText).join(", ");
  const started = hasText(contact.email) || hasText(contact.phone) || contact.links.length > 0;
  const more = [
    count(profile.projects.filter((entry) => hasText(entry.name)).length, "project"),
    count(
      profile.certifications.filter((entry) => hasText(entry.name)).length,
      "certification",
    ),
    count(profile.languages.filter((entry) => hasText(entry.name)).length, "language"),
  ].filter(Boolean);

  return {
    contact: named || (started ? "Added" : "Empty"),
    summary: hasText(summary?.text) ? "Added" : "Empty",
    experience:
      count(
        experience.filter((job) => hasText(job.title) || hasText(job.company)).length,
        "job",
      ) || "Empty",
    education:
      count(education.filter((entry) => hasText(entry.school)).length, "entry", "entries") ||
      "Empty",
    skills: count(skills.filter((skill) => hasText(skill.name)).length, "skill") || "Empty",
    more: more.join(", ") || "Optional",
  };
}
