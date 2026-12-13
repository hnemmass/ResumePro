"use client";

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
                  onChange={(event) =>
                    row.update(
                      event.target.checked
                        ? { current: true, end: undefined }
                        : { current: undefined },
                    )
                  }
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
