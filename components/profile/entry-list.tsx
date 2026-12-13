"use client";

import { Fragment, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { addItem, moveItem, removeItem, updateItem } from "@/lib/profile/edit";
import { MAX_ENTRIES } from "@/lib/profile/schema";
import { ConfirmRemove, MoveButtons } from "./fields";

/** Where an entry sits in its list, and what can be done to it. */
export type Row<T> = {
  index: number;
  count: number;
  isNew: boolean;
  update: (changes: Partial<Omit<T, "id">>) => void;
  move: (step: -1 | 1) => void;
  remove: () => void;
};

/** A titled list of entries with a button that adds one. */
export function EntryList<T extends { id: string }>({
  title,
  addLabel,
  entries,
  newEntry,
  onChange,
  children,
}: {
  title: string;
  addLabel: string;
  entries: T[];
  newEntry: (id: string) => T;
  onChange: (entries: T[]) => void;
  children: (entry: T, row: Row<T>) => ReactNode;
}) {
  const [addedId, setAddedId] = useState<string>();
  // State, not a ref: `remove` is handed to the entries while rendering.
  const [add, setAdd] = useState<HTMLElement | null>(null);

  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
      {entries.map((entry, index) => (
        <Fragment key={entry.id}>
          {children(entry, {
            index,
            count: entries.length,
            isNew: entry.id === addedId,
            update: (changes) => onChange(updateItem(entries, entry.id, changes)),
            move: (step) => onChange(moveItem(entries, entry.id, step)),
            remove: () => {
              onChange(removeItem(entries, entry.id));
              add?.focus();
            },
          })}
        </Fragment>
      ))}
      <Button
        ref={setAdd}
        type="button"
        variant="outline"
        disabled={entries.length >= MAX_ENTRIES}
        onClick={() => {
          const id = crypto.randomUUID();
          setAddedId(id);
          onChange(addItem(entries, newEntry(id)));
        }}
      >
        {addLabel}
      </Button>
    </section>
  );
}

/** An entry that opens to be edited and closes to one line. */
export function EntryCard<T>({
  kind,
  name,
  summary,
  empty,
  row,
  children,
}: {
  kind: "Job" | "Education" | "Project" | "Certification";
  /** What the buttons call this entry, once it has a name. */
  name: string;
  summary: string[];
  empty: boolean;
  row: Row<T>;
  children: (autoFocus: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState(row.isNew);
  // Focus follows the card only after the person opens or closes it.
  const [toggled, setToggled] = useState(false);
  const noun = kind.toLowerCase();
  const toggle = () => {
    setOpen(!open);
    setToggled(true);
  };

  return (
    <div
      role="group"
      aria-label={`${kind} ${row.index + 1}`}
      className="flex flex-col gap-3 rounded-lg border bg-card p-4"
    >
      {open ? (
        children(row.isNew || toggled)
      ) : (
        <p className="min-w-0 break-words">
          {summary.filter(Boolean).join(", ") || `Untitled ${noun}`}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          aria-label={open ? undefined : `Edit ${name || noun}`}
          autoFocus={toggled && !open}
          onClick={toggle}
        >
          {open ? "Done" : "Edit"}
        </Button>
        <MoveButtons
          name={name || noun}
          index={row.index}
          count={row.count}
          onMove={row.move}
        />
        {open ? (
          <ConfirmRemove label={`Remove ${noun}`} empty={empty} onRemove={row.remove} />
        ) : null}
      </div>
    </div>
  );
}
