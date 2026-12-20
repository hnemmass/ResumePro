"use client";

import { isBlankProfile } from "@/lib/profile/empty";
import type { Profile } from "@/lib/profile/schema";
import { sectionStatus } from "@/lib/profile/section-status";
import { CertificationsSection } from "./certifications-section";
import { ContactFields, SummaryField } from "./contact-section";
import { EducationSection } from "./education-section";
import { ExperienceSection } from "./experience-section";
import { LanguagesSection, SkillsSection } from "./line-sections";
import { ProfileSection } from "./profile-section";
import { ProjectsSection } from "./projects-section";

/** The whole profile, one closed section for each part of it. */
export function ProfileForm({
  profile,
  onChange,
  disabled,
}: {
  profile: Profile;
  onChange: (profile: Profile) => void;
  disabled: boolean;
}) {
  const status = sectionStatus(profile);

  return (
      <fieldset
        disabled={disabled}
        className="flex min-w-0 flex-col border-t"
      >
        <ProfileSection
          title="Contact"
          status={status.contact}
          startOpen={isBlankProfile(profile)}
        >
          {/* The row already names it on screen. */}
          <div className="contents [&>section>h2]:hidden">
            <ContactFields profile={profile} onChange={onChange} />
          </div>
        </ProfileSection>
        <ProfileSection title="Summary" status={status.summary}>
          <SummaryField profile={profile} onChange={onChange} />
        </ProfileSection>
        <ProfileSection
          title="Experience"
          status={status.experience}
          startOpen={!isBlankProfile(profile)}
        >
          <div className="contents [&>section>h2]:hidden">
            <ExperienceSection
              jobs={profile.experience}
              onChange={(experience) => onChange({ ...profile, experience })}
            />
          </div>
        </ProfileSection>
        <ProfileSection title="Education" status={status.education}>
          <div className="contents [&>section>h2]:hidden">
            <EducationSection
              education={profile.education}
              onChange={(education) => onChange({ ...profile, education })}
            />
          </div>
        </ProfileSection>
        <ProfileSection title="Skills" status={status.skills}>
          <div className="contents [&>section>h2]:hidden">
            <SkillsSection
              skills={profile.skills}
              onChange={(skills) => onChange({ ...profile, skills })}
            />
          </div>
        </ProfileSection>
        <ProfileSection title="More" status={status.more}>
          <ProjectsSection
            projects={profile.projects}
            onChange={(projects) => onChange({ ...profile, projects })}
          />
          <CertificationsSection
            certifications={profile.certifications}
            onChange={(certifications) => onChange({ ...profile, certifications })}
          />
          <LanguagesSection
            languages={profile.languages}
            onChange={(languages) => onChange({ ...profile, languages })}
          />
        </ProfileSection>
      </fieldset>
  );
}
