"use client";

import { useState } from "react";
import { isBlank } from "@/lib/profile/form";
import type { Profile } from "@/lib/profile/schema";
import { Bullets } from "./bullets";
import { EntryCard, EntryList } from "./entry-list";
import { DateField, TextField } from "./fields";

type Job = Profile["experience"][number];

const newJob = (id: string): Job => ({ id, title: "", company: "", bullets: [] });

export function ExperienceSection({
  jobs,
  onChange,
}: {
  jobs: Job[];
  onChange: (jobs: Job[]) => void;
}) {
  // End dates set aside by "I work here now", to bring back if it is unticked.
  // Not saved: a current job has no end.
  const [setAside, setSetAside] = useState<Record<string, string | undefined>>({});

  const setCurrent = (job: Job, current: boolean, update: (changes: Partial<Job>) => void) => {
    if (current) setSetAside({ ...setAside, [job.id]: job.end });
    update(
      current
        ? { current: true, end: undefined }
        : { current: undefined, end: setAside[job.id] },
    );
  };

  return (
    <EntryList
      title="Experience"
      addLabel="Add experience"
      entries={jobs}
      newEntry={newJob}
      onChange={onChange}
    >
      {(job, row) => (
        <EntryCard
          kind="Job"
          name={job.title}
          summary={[job.title, job.company]}
          empty={isBlank(job)}
          row={row}
        >
          {(autoFocus) => (
            <>
              <TextField
                label="Job title"
                autoFocus={autoFocus}
                value={job.title}
                onChange={(title) => row.update({ title })}
              />
              <TextField
                label="Company"
                value={job.company}
                onChange={(company) => row.update({ company })}
              />
              <DateField
                label="Start"
                value={job.start}
                onChange={(start) => row.update({ start })}
              />
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={job.current ?? false}
                  onChange={(event) => setCurrent(job, event.target.checked, row.update)}
                />
                I work here now
              </label>
              {job.current ? null : (
                <DateField
                  label="End"
                  value={job.end}
                  onChange={(end) => row.update({ end })}
                />
              )}
              <Bullets
                bullets={job.bullets}
                onChange={(bullets) => row.update({ bullets })}
              />
            </>
          )}
        </EntryCard>
      )}
    </EntryList>
  );
}
