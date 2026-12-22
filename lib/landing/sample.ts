/**
 * The made-up example on the landing page: one profile, one job post, the
 * match and the suggested changes, as the product would show them.
 */

import type { Requirement } from "@/lib/job/schema";

/** Sam's saved profile, by line, so each claim below can point at its source. */
export const SAMPLE_PROFILE = {
  name: "Sam Rivera",
  contact: "sam@example.com · York",
  role: "Project coordinator, Northwind",
  lines: {
    summary: "Project coordinator who plans releases and keeps teams on schedule.",
    releases: "Ran weekly releases for three teams.",
    notes: "Wrote the release notes for every launch.",
    calendar: "Kept the shared calendar for 25 people.",
    skills: "Scheduling, release planning, Jira",
  },
} as const;

export type SampleLine = keyof typeof SAMPLE_PROFILE.lines;

export const SAMPLE_JOB = {
  title: "Release manager",
  company: "Brightwave",
  post:
    "We’re hiring a release manager to coordinate launches across our product teams. " +
    "You’ll write clear release notes, track launch risks and work in Jira every day. " +
    "Experience with CI/CD pipelines is a plus.",
} as const;

export type SampleRequirement = Omit<Requirement, "sourceIds"> & {
  sourceIds: SampleLine[];
  /** For a requirement that isn't met: what to do about it. */
  note?: string;
};

export const SAMPLE_REQUIREMENTS: SampleRequirement[] = [
  {
    id: "coordinate",
    text: "Coordinate releases across teams",
    importance: "must",
    status: "met",
    sourceIds: ["releases"],
  },
  {
    id: "notes",
    text: "Clear release notes",
    importance: "must",
    status: "met",
    sourceIds: ["notes"],
  },
  {
    id: "risks",
    text: "Track launch risks",
    importance: "must",
    status: "unclear",
    sourceIds: [],
    note: "Your profile doesn’t say this. Add it if it’s true.",
  },
  { id: "jira", text: "Jira", importance: "nice", status: "met", sourceIds: ["skills"] },
  {
    id: "pipelines",
    text: "CI/CD pipelines",
    importance: "nice",
    status: "missing",
    sourceIds: [],
    note: "Nothing in your profile. Left off the resume.",
  },
];

export type SampleChange = {
  number: number;
  heading: string;
  /** The profile line it starts from. */
  from: SampleLine;
  after: string;
  reason: string;
  /** Shown when a change goes further than the profile. */
  flag?: string;
  decision: "accepted" | "rejected";
};

export const SAMPLE_CHANGES: SampleChange[] = [
  {
    number: 1,
    heading: "Summary rewritten",
    from: "summary",
    after: "Project coordinator who runs weekly releases and writes the notes for every launch.",
    reason: "Leads with two of the post’s must-haves.",
    decision: "accepted",
  },
  {
    number: 2,
    heading: "Bullet reworded",
    from: "releases",
    after: "Coordinated weekly releases across three teams.",
    reason: "The post asks you to coordinate releases across teams.",
    decision: "accepted",
  },
  {
    number: 3,
    heading: "Skill moved first",
    from: "skills",
    after: "Jira, release planning, scheduling",
    reason: "The post works in Jira every day.",
    decision: "accepted",
  },
  {
    number: 4,
    heading: "Bullet reworded",
    from: "calendar",
    after: "Tracked launch risks for 25 people.",
    reason: "The post asks you to track launch risks.",
    flag: "Tracking risks isn’t in your profile.",
    decision: "rejected",
  },
];

/** The change a profile line ended up with, if it was accepted. */
export function acceptedChange(line: SampleLine): SampleChange | undefined {
  return SAMPLE_CHANGES.find(
    (change) => change.from === line && change.decision === "accepted",
  );
}
