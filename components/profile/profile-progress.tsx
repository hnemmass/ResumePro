import { completeness, missingText } from "@/lib/profile/completeness";
import type { Profile } from "@/lib/profile/schema";

export function ProfileProgress({ profile }: { profile: Profile }) {
  const { done, total, missing } = completeness(profile);

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm">{missingText(missing)}</p>
      <progress
        aria-label="Profile progress"
        className="h-2 w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary"
        value={done}
        max={total}
      />
    </div>
  );
}
