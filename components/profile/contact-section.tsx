"use client";

import { useState } from "react";
import { parseLinks, setSummary } from "@/lib/profile/form";
import { MAX_LINK, type Profile } from "@/lib/profile/schema";
import { TextBox, TextField } from "./fields";

type Props = {
  profile: Profile;
  onChange: (profile: Profile) => void;
};

export function ContactSection(props: Props) {
  return (
    <>
      <ContactFields {...props} />
      <SummaryField {...props} />
    </>
  );
}

export function SummaryField({ profile, onChange }: Props) {
  return (
    <TextBox
      label="Summary"
      value={profile.summary?.text ?? ""}
      onChange={(text) => onChange(setSummary(profile, text, crypto.randomUUID()))}
    />
  );
}

export function ContactFields({ profile, onChange }: Props) {
  const { contact } = profile;
  // Kept as typed, so a new empty line is not removed while typing.
  const [links, setLinks] = useState(() => contact.links.join("\n"));
  // Links that changed from outside, say on the profile, replace what is typed.
  const stored = contact.links.join("\n");
  const [seen, setSeen] = useState(stored);
  if (seen !== stored) {
    setSeen(stored);
    if (parseLinks(links).join("\n") !== stored) setLinks(stored);
  }
  const set = (changes: Partial<Profile["contact"]>) =>
    onChange({ ...profile, contact: { ...contact, ...changes } });

  return (
    <section aria-label="Contact" className="flex flex-col gap-3">
      <h2 className="font-semibold">Contact</h2>
      <TextField
        label="Full name"
        autoComplete="name"
        value={contact.fullName}
        onChange={(fullName) => set({ fullName })}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        value={contact.email}
        onChange={(email) => set({ email })}
      />
      <TextField
        label="Phone"
        type="tel"
        autoComplete="tel"
        value={contact.phone ?? ""}
        onChange={(phone) => set({ phone: phone || undefined })}
      />
      <TextField
        label="Location"
        value={contact.location ?? ""}
        onChange={(location) => set({ location: location || undefined })}
      />
      <TextBox
        label="Links, one per line"
        // Room for several long ones; each is limited on its own.
        maxLength={MAX_LINK * 10}
        value={links}
        onChange={(value) => {
          setLinks(value);
          set({ links: parseLinks(value) });
        }}
      />
    </section>
  );
}
