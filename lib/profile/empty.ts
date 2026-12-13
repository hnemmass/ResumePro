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
