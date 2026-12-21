import { CertificationsSection } from "@/components/profile/certifications-section";
import { ContactSection } from "@/components/profile/contact-section";
import { EducationSection } from "@/components/profile/education-section";
import { ExperienceSection } from "@/components/profile/experience-section";
import {
  LanguagesSection,
  SkillsSection,
} from "@/components/profile/line-sections";
import { ProjectsSection } from "@/components/profile/projects-section";
import type { SaveState } from "@/lib/profile/autosave";
import type { Profile } from "@/lib/profile/schema";
import type { EditWarning } from "@/lib/tailoring/edits";

const STATUS_TEXT: Partial<Record<SaveState["status"], string>> = {
  unsaved: "Saving",
  saving: "Saving",
  saved: "Saved",
};

type Props = {
  profile: Profile;
  onChange: (profile: Profile) => void;
  save: SaveState;
  warnings: EditWarning[];
  ready: boolean;
};

/** Everything on this version, with the same fields as the profile. */
export function EditResume({
  profile,
  onChange,
  save,
  warnings,
  ready,
}: Props) {
  return (
    <section aria-label="Edit this resume" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Edit this resume</h2>
        <span role="status" className="text-sm text-muted-foreground">
          {save.error ? "Not saved" : STATUS_TEXT[save.status]}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        Edits are for this job only. Your profile isn&apos;t changed. An edit is
        used over a suggested change to the same text.
      </p>
      {warnings.length > 0 ? (
        <ul
          aria-label="Check your edits"
          className="flex flex-col gap-2 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-warning"
        >
          {warnings.map((warning) => (
            <li key={warning.id} className="wrap-anywhere text-sm">
              <strong>Check this:</strong> “{warning.text}” {warning.flag}
            </li>
          ))}
        </ul>
      ) : null}
      <fieldset disabled={!ready} className="flex min-w-0 flex-col gap-4">
        <ContactSection profile={profile} onChange={onChange} />
        <ExperienceSection
          jobs={profile.experience}
          onChange={(experience) => onChange({ ...profile, experience })}
        />
        <EducationSection
          education={profile.education}
          onChange={(education) => onChange({ ...profile, education })}
        />
        <SkillsSection
          skills={profile.skills}
          onChange={(skills) => onChange({ ...profile, skills })}
        />
        <ProjectsSection
          projects={profile.projects}
          onChange={(projects) => onChange({ ...profile, projects })}
        />
        <CertificationsSection
          certifications={profile.certifications}
          onChange={(certifications) =>
            onChange({ ...profile, certifications })
          }
        />
        <LanguagesSection
          languages={profile.languages}
          onChange={(languages) => onChange({ ...profile, languages })}
        />
      </fieldset>
    </section>
  );
}
