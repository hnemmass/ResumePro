"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { addItem, moveItem, removeItem, updateItem } from "@/lib/profile/edit";
import { MAX_ENTRIES, type Profile } from "@/lib/profile/schema";
import { ConfirmRemove, DateField, MoveButtons, TextBox, TextField } from "./fields";

type Job = Profile["experience"][number];

const newJob = (): Job => ({ id: crypto.randomUUID(), title: "", company: "", bullets: [] });

const isBlank = (job: Job) =>
  !job.title && !job.company && !job.start && !job.end && job.bullets.every((b) => !b.text);

function Bullets({
  bullets,
  onChange,
}: {
  bullets: Job["bullets"];
  onChange: (bullets: Job["bullets"]) => void;
}) {
  const [addedId, setAddedId] = useState<string>();
  const add = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex flex-col gap-3">
      {bullets.map((bullet, index) => (
        <div key={bullet.id} className="flex flex-col gap-2">
          <TextBox
            label={`Bullet ${index + 1}`}
            autoFocus={bullet.id === addedId}
            value={bullet.text}
            onChange={(text) => onChange(updateItem(bullets, bullet.id, { text }))}
          />
          <div className="flex flex-wrap gap-2">
            <MoveButtons
              name={`bullet ${index + 1}`}
              index={index}
              count={bullets.length}
              onMove={(step) => onChange(moveItem(bullets, bullet.id, step))}
            />
            <ConfirmRemove
              label="Remove"
              ariaLabel={`Remove bullet ${index + 1}`}
              empty={!bullet.text}
              onRemove={() => {
                onChange(removeItem(bullets, bullet.id));
                add.current?.focus();
              }}
            />
          </div>
        </div>
      ))}
      <Button
        ref={add}
        type="button"
        variant="outline"
        disabled={bullets.length >= MAX_ENTRIES}
        onClick={() => {
          const id = crypto.randomUUID();
          setAddedId(id);
          onChange(addItem(bullets, { id, text: "" }));
        }}
      >
        Add bullet
      </Button>
    </div>
  );
}

function JobCard({
  job,
  index,
  count,
  isNew,
  onChange,
  onMove,
  onRemove,
}: {
  job: Job;
  index: number;
  count: number;
  isNew: boolean;
  onChange: (changes: Partial<Omit<Job, "id">>) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(isNew);
  // Focus follows the card only after the person opens or closes it.
  const [toggled, setToggled] = useState(false);
  const name = job.title || "job";
  const toggle = () => {
    setOpen(!open);
    setToggled(true);
  };

  return (
    <div
      role="group"
      aria-label={`Job ${index + 1}`}
      className="flex flex-col gap-3 rounded-lg border bg-card p-4"
    >
      {open ? (
        <>
          <TextField
            label="Job title"
            autoFocus={isNew || toggled}
            value={job.title}
            onChange={(title) => onChange({ title })}
          />
          <TextField
            label="Company"
            value={job.company}
            onChange={(company) => onChange({ company })}
          />
          <DateField label="Start" value={job.start} onChange={(start) => onChange({ start })} />
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={job.current ?? false}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? { current: true, end: undefined }
                    : { current: undefined },
                )
              }
            />
            I work here now
          </label>
          {job.current ? null : (
            <DateField label="End" value={job.end} onChange={(end) => onChange({ end })} />
          )}
          <Bullets bullets={job.bullets} onChange={(bullets) => onChange({ bullets })} />
        </>
      ) : (
        <p className="min-w-0 break-words">
          {[job.title, job.company].filter(Boolean).join(", ") || "Untitled job"}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          aria-label={open ? undefined : `Edit ${name}`}
          autoFocus={toggled && !open}
          onClick={toggle}
        >
          {open ? "Done" : "Edit"}
        </Button>
        <MoveButtons name={name} index={index} count={count} onMove={onMove} />
        {open ? (
          <ConfirmRemove label="Remove job" empty={isBlank(job)} onRemove={onRemove} />
        ) : null}
      </div>
    </div>
  );
}

export function ExperienceSection({
  jobs,
  onChange,
}: {
  jobs: Profile["experience"];
  onChange: (jobs: Profile["experience"]) => void;
}) {
  const [addedId, setAddedId] = useState<string>();
  const add = useRef<HTMLButtonElement>(null);

  return (
    <section aria-label="Experience" className="flex flex-col gap-3">
      <h2 className="font-semibold">Experience</h2>
      {jobs.map((job, index) => (
        <JobCard
          key={job.id}
          job={job}
          index={index}
          count={jobs.length}
          isNew={job.id === addedId}
          onChange={(changes) => onChange(updateItem(jobs, job.id, changes))}
          onMove={(step) => onChange(moveItem(jobs, job.id, step))}
          onRemove={() => {
            onChange(removeItem(jobs, job.id));
            add.current?.focus();
          }}
        />
      ))}
      <Button
        ref={add}
        type="button"
        variant="outline"
        disabled={jobs.length >= MAX_ENTRIES}
        onClick={() => {
          const job = newJob();
          setAddedId(job.id);
          onChange(addItem(jobs, job));
        }}
      >
        Add experience
      </Button>
    </section>
  );
}
