"use client";

import { isBlank } from "@/lib/profile/form";
import type { Profile } from "@/lib/profile/schema";
import { Bullets } from "./bullets";
import { EntryCard, EntryList } from "./entry-list";
import { TextField } from "./fields";

type Project = Profile["projects"][number];

const newProject = (id: string): Project => ({ id, name: "", bullets: [] });

export function ProjectsSection({
  projects,
  onChange,
}: {
  projects: Project[];
  onChange: (projects: Project[]) => void;
}) {
  return (
    <EntryList
      title="Projects"
      addLabel="Add project"
      entries={projects}
      newEntry={newProject}
      onChange={onChange}
    >
      {(project, row) => (
        <EntryCard
          kind="Project"
          name={project.name}
          summary={[project.name]}
          empty={isBlank(project)}
          row={row}
        >
          {(autoFocus) => (
            <>
              <TextField
                label="Project name"
                autoFocus={autoFocus}
                value={project.name}
                onChange={(name) => row.update({ name })}
              />
              <Bullets
                bullets={project.bullets}
                onChange={(bullets) => row.update({ bullets })}
              />
            </>
          )}
        </EntryCard>
      )}
    </EntryList>
  );
}
