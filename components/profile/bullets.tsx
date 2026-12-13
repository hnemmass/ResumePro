"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { addItem, moveItem, removeItem, updateItem } from "@/lib/profile/edit";
import { MAX_ENTRIES, type Profile } from "@/lib/profile/schema";
import { ConfirmRemove, MoveButtons, TextBox } from "./fields";

type Line = Profile["experience"][number]["bullets"][number];

export function Bullets({
  bullets,
  onChange,
}: {
  bullets: Line[];
  onChange: (bullets: Line[]) => void;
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
