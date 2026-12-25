import type { ReactNode } from "react";
import { AppBar } from "@/components/app-bar";
import { SiteFooter } from "@/components/site-footer";

export type LegalSection = { title: string; lines: readonly ReactNode[] };

type LegalPageProps = {
  title: string;
  /** "Last updated" date, for pages whose wording binds. */
  updated?: string;
  intro?: ReactNode;
  sections: readonly LegalSection[];
  children?: ReactNode;
};

/** One readable column for Pricing, Terms and Refunds, with the site footer. */
export function LegalPage({ title, updated, intro, sections, children }: LegalPageProps) {
  return (
    <>
      <AppBar links={[{ href: "/sign-in", label: "Sign in" }]} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-title font-semibold">{title}</h1>
          {updated ? (
            <p className="text-sm text-muted-foreground">Last updated {updated}</p>
          ) : null}
        </div>
        {intro}
        {sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h2 className="font-semibold text-primary">{section.title}</h2>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {section.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
