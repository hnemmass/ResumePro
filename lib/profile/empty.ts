import type { Profile } from "./schema";

/** What a person starts from before typing or importing anything. */
export function emptyProfile(): Profile {
  return {
    version: 1,
    contact: { fullName: "", email: "", links: [] },
    experience: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    languages: [],
  };
}

/** Nothing typed or imported, so it can be replaced without asking. */
export function isBlankProfile(profile: Profile): boolean {
  const { contact, summary, ...rest } = profile;
  const { links, ...details } = contact;
  const lists = Object.values(rest).filter(Array.isArray);

  return (
    !summary &&
    !links.length &&
    Object.values(details).every((value) => !value) &&
    lists.every((list) => !list.length)
  );
}
