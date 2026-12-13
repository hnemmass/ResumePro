"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dateChange, joinDate, splitDate } from "@/lib/profile/form";
import { formatDate } from "@/lib/profile/format";
import { MAX_NAME, MAX_TEXT } from "@/lib/profile/schema";

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
};

export function TextField({
  label,
  value,
  onChange,
  autoFocus,
  type = "text",
  autoComplete = "off",
}: FieldProps & { type?: "text" | "email" | "tel"; autoComplete?: string }) {
  // Pages are kept alive, so a fixed id could match a hidden one.
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        maxLength={MAX_NAME}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function TextBox({
  label,
  value,
  onChange,
  autoFocus,
  maxLength = MAX_TEXT,
}: FieldProps & { maxLength?: number }) {
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        autoFocus={autoFocus}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
const monthName = (month: string) => formatDate(`2000-${month}`).split(" ")[0];

/** Month is optional: many resumes give only the year. */
export function DateField({
  label,
  value,
  onChange,
}: {
  label: "Start" | "End" | "Issue";
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  const [fields, setFields] = useState(() => splitDate(value));
  const incomplete = (fields.year || fields.month) && !joinDate(fields.year, fields.month);

  const update = (next: typeof fields) => {
    setFields(next);
    const change = dateChange(next.year, next.month);
    if (change) onChange(change.value);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor={`${id}-month`}>{label} month</Label>
          <select
            id={`${id}-month`}
            className="min-h-11 rounded-sm border border-input bg-card px-2 text-base md:text-sm"
            value={fields.month}
            onChange={(event) => update({ ...fields, month: event.target.value })}
          >
            <option value="">None</option>
            {MONTHS.map((month) => (
              <option key={month} value={month}>
                {monthName(month)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor={`${id}-year`}>{label} year</Label>
          <Input
            id={`${id}-year`}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            aria-describedby={incomplete ? `${id}-hint` : undefined}
            value={fields.year}
            onChange={(event) => update({ ...fields, year: event.target.value })}
          />
        </div>
      </div>
      {incomplete ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          Not saved yet: enter a four-digit year, or clear both to remove the date.
        </p>
      ) : null}
    </div>
  );
}

/** Asks before removing something that has text in it. */
export function ConfirmRemove({
  label,
  ariaLabel,
  empty,
  onRemove,
}: {
  label: string;
  ariaLabel?: string;
  empty: boolean;
  onRemove: () => void;
}) {
  const [step, setStep] = useState<"idle" | "asking" | "kept">("idle");
  const question = useId();

  if (step === "asking") {
    return (
      <div role="group" aria-labelledby={question} className="flex flex-wrap items-center gap-2">
        <span id={question} className="text-sm">
          Remove for good?
        </span>
        <Button type="button" variant="outline" onClick={onRemove}>
          Confirm remove
        </Button>
        <Button type="button" variant="outline" autoFocus onClick={() => setStep("kept")}>
          Keep
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      aria-label={ariaLabel}
      autoFocus={step === "kept"}
      onClick={() => (empty ? onRemove() : setStep("asking"))}
    >
      {label}
    </Button>
  );
}

/** A move past either end is shown as unavailable but keeps keyboard focus. */
export function MoveButtons({
  name,
  index,
  count,
  onMove,
}: {
  name: string;
  index: number;
  count: number;
  onMove: (step: -1 | 1) => void;
}) {
  if (count < 2) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        focusableWhenDisabled
        onClick={() => onMove(-1)}
      >
        Up
      </Button>
      <Button
        type="button"
        variant="outline"
        aria-label={`Move ${name} down`}
        disabled={index === count - 1}
        focusableWhenDisabled
        onClick={() => onMove(1)}
      >
        Down
      </Button>
    </>
  );
}
