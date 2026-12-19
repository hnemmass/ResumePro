import Link from "next/link";

export type AppLink = {
  href: "/applications" | "/account" | "/profile" | "/sign-in";
  label: string;
};

type AppBarProps = {
  /** Shown on signed-in screens, so it is clear whose account is open. */
  email?: string;
  links?: readonly AppLink[];
};

export function AppBar({ email, links = [] }: AppBarProps) {
  // Only visitors are offered sign-in, and signed-out screens pass no links.
  const signedIn = links.length > 0 && links.every(({ href }) => href !== "/sign-in");

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-6 py-1 text-sm">
      <Link
        href={signedIn ? "/applications" : "/"}
        className="mr-auto inline-flex min-h-11 items-center font-semibold"
      >
        ResumePro
      </Link>
      {email ? (
        <span className="min-w-0 break-all text-muted-foreground">{email}</span>
      ) : null}
      {links.map((link) => (
        <Link
          key={link.href}
          className="inline-flex min-h-11 items-center underline"
          href={link.href}
        >
          {link.label}
        </Link>
      ))}
    </header>
  );
}
