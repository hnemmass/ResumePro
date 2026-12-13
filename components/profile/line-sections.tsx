"use client";

/** Skills and languages: entries short enough to edit in place. */

import type { ReactNode } from "react";
import { isBlank } from "@/lib/profile/form";
import type { Profile } from "@/lib/profile/schema";
import { EntryList, type Row } from "./entry-list";
import { ConfirmRemove, MoveButtons, TextField } from "./fields";

type Skill = Profile["skills"][number];
type Language = Profile["languages"][number];

const newSkill = (id: string): Skill => ({ id, name: "" });
const newLanguage = (id: string): Language => ({ id, name: "" });

function Line<T extends object>({
  noun,
  entry,
  row,
  children,
}: {
  noun: "skill" | "language";
  entry: T;
  row: Row<T>;
  children: ReactNode;
}) {
  const name = `${noun} ${row.index + 1}`;

  return (
    <div className="flex flex-wrap items-end gap-2">
      {children}
      <MoveButtons name={name} index={row.index} count={row.count} onMove={row.move} />
      <ConfirmRemove
        label="Remove"
        ariaLabel={`Remove ${name}`}
        empty={isBlank(entry)}
        onRemove={row.remove}
      />
    </div>
  );
}

export function SkillsSection({
  skills,
  onChange,
}: {
  skills: Skill[];
  onChange: (skills: Skill[]) => void;
}) {
  return (
    <EntryList
      title="Skills"
      addLabel="Add skill"
      entries={skills}
      newEntry={newSkill}
      onChange={onChange}
    >
      {(skill, row) => (
        <Line noun="skill" entry={skill} row={row}>
          <div className="min-w-32 flex-1">
            <TextField
              label={`Skill ${row.index + 1}`}
              autoFocus={row.isNew}
              value={skill.name}
              onChange={(name) => row.update({ name })}
            />
          </div>
        </Line>
      )}
    </EntryList>
  );
}

export function LanguagesSection({
  languages,
  onChange,
}: {
  languages: Language[];
  onChange: (languages: Language[]) => void;
}) {
  return (
    <EntryList
      title="Languages"
      addLabel="Add language"
      entries={languages}
      newEntry={newLanguage}
      onChange={onChange}
    >
      {(language, row) => (
        <Line noun="language" entry={language} row={row}>
          <div className="min-w-32 flex-1">
            <TextField
              label={`Language ${row.index + 1}`}
              autoFocus={row.isNew}
              value={language.name}
              onChange={(name) => row.update({ name })}
            />
          </div>
          <div className="min-w-32 flex-1">
            <TextField
              label={`Level ${row.index + 1}`}
              value={language.level ?? ""}
              onChange={(level) => row.update({ level: level || undefined })}
            />
          </div>
        </Line>
      )}
    </EntryList>
  );
}
