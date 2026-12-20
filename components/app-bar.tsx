import Link from "next/link";

export type AppLink = {
  href: "/applications" | "/account" | "/profile" | "/sign-in";
  label: string;
};

/** The same three places on every signed-in screen, in the same order. */
export const SIGNED_IN_LINKS = [
  { href: "/applications", label: "Applications" },
  { href: "/profile", label: "Profile" },
  { href: "/account", label: "Account" },
] as const satisfies readonly AppLink[];

type AppBarProps = {
  /** Shown on signed-in screens, so it is clear whose account is open. */
  email?: string;
  links?: readonly AppLink[];
  /** The link for the screen that is open, marked as the current page. */
  current?: AppLink["href"];
};

export function AppBar({ email, links = [], current }: AppBarProps) {
  // Only visitors are offered sign-in, and signed-out screens pass no links.
  const signedIn =
    links.length > 0 && links.every(({ href }) => href !== "/sign-in");

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b bg-card px-6 py-1 text-sm">
      <Link
        href={signedIn ? "/applications" : "/"}
        className="mr-auto inline-flex min-h-11 items-center font-semibold text-primary"
      >
        ResumePro
      </Link>
      {email ? (
        <span className="min-w-0 break-all text-muted-foreground">{email}</span>
      ) : null}
      {links.length > 0 ? (
        <nav aria-label="Main" className="flex flex-wrap gap-x-6">
          {links.map((link) => (
            <Link
              key={link.href}
              aria-current={link.href === current ? "page" : undefined}
              className="inline-flex min-h-11 items-center border-b-2 border-transparent underline aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary aria-[current=page]:no-underline"
              href={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
