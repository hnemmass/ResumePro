"use client";

import { isBlank } from "@/lib/profile/form";
import type { Profile } from "@/lib/profile/schema";
import { EntryCard, EntryList } from "./entry-list";
import { DateField, TextField } from "./fields";

type Study = Profile["education"][number];

const newStudy = (id: string): Study => ({ id, school: "", qualification: "" });

export function EducationSection({
  education,
  onChange,
}: {
  education: Study[];
  onChange: (education: Study[]) => void;
}) {
  return (
    <EntryList
      title="Education"
      addLabel="Add education"
      entries={education}
      newEntry={newStudy}
      onChange={onChange}
    >
      {(study, row) => (
        <EntryCard
          kind="Education"
          name={study.school}
          summary={[study.school, study.qualification]}
          empty={isBlank(study)}
          row={row}
        >
          {(autoFocus) => (
            <>
              <TextField
                label="School"
                autoFocus={autoFocus}
                value={study.school}
                onChange={(school) => row.update({ school })}
              />
              <TextField
                label="Qualification"
                value={study.qualification}
                onChange={(qualification) => row.update({ qualification })}
              />
              <DateField
                label="Start"
                value={study.start}
                onChange={(start) => row.update({ start })}
              />
              <DateField
                label="End"
                value={study.end}
                onChange={(end) => row.update({ end })}
              />
            </>
          )}
        </EntryCard>
      )}
    </EntryList>
  );
}
