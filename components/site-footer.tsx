import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/legal/seller";

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/terms", label: "Terms" },
  { href: "/refunds", label: "Refunds" },
  { href: "/privacy", label: "Privacy" },
] as const;

/**
 * The same links at the foot of every public page, so pricing and the
 * policies are always one click away (Paddle's website review asks for this).
 */
export function SiteFooter() {
  return (
    // On the right, clear of the dev server's corner badge, which tests would click instead.
    <footer className="mx-auto flex w-full max-w-[1100px] flex-wrap justify-end gap-x-6 border-t px-4 py-4 text-sm split:px-6">
      <nav aria-label="Site" className="flex flex-wrap justify-end gap-x-6">
        {LINKS.map(({ href, label }) => (
          <Link key={href} className="inline-flex min-h-11 items-center underline" href={href}>
            {label}
          </Link>
        ))}
        <a className="inline-flex min-h-11 items-center underline" href={`mailto:${CONTACT_EMAIL}`}>
          Contact
        </a>
      </nav>
    </footer>
  );
}
