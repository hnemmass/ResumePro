"use client";

import { isBlank } from "@/lib/profile/form";
import type { Profile } from "@/lib/profile/schema";
import { EntryCard, EntryList } from "./entry-list";
import { DateField, TextField } from "./fields";

type Certification = Profile["certifications"][number];

const newCertification = (id: string): Certification => ({ id, name: "" });

export function CertificationsSection({
  certifications,
  onChange,
}: {
  certifications: Certification[];
  onChange: (certifications: Certification[]) => void;
}) {
  return (
    <EntryList
      title="Certifications"
      addLabel="Add certification"
      entries={certifications}
      newEntry={newCertification}
      onChange={onChange}
    >
      {(certification, row) => (
        <EntryCard
          kind="Certification"
          name={certification.name}
          summary={[certification.name, certification.issuer ?? ""]}
          empty={isBlank(certification)}
          row={row}
        >
          {(autoFocus) => (
            <>
              <TextField
                label="Certification"
                autoFocus={autoFocus}
                value={certification.name}
                onChange={(name) => row.update({ name })}
              />
              <TextField
                label="Issuer"
                value={certification.issuer ?? ""}
                onChange={(issuer) => row.update({ issuer: issuer || undefined })}
              />
              <DateField
                label="Issue"
                value={certification.date}
                onChange={(date) => row.update({ date })}
              />
            </>
          )}
        </EntryCard>
      )}
    </EntryList>
  );
}
