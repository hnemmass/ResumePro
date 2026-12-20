import type { Profile } from "@/lib/profile/schema";

/**
 * The profile with one more skill, typed or confirmed by its owner. A skill
 * already there under any case is kept, so the id it returns may be the old one.
 */
export function withSkill(
  profile: Profile,
  name: string,
  id: string,
): { profile: Profile; skillId: string } {
  const clean = name.trim();
  const same = profile.skills.find(
    (skill) => skill.name.trim().toLowerCase() === clean.toLowerCase(),
  );
  if (same) return { profile, skillId: same.id };

  return {
    profile: { ...profile, skills: [...profile.skills, { id, name: clean }] },
    skillId: id,
  };
}
