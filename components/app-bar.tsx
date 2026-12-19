import Link from "next/link";

export type AppLink = {
  href: "/applications" | "/account" | "/profile" | "/sign-in";
  label: string;
};

type AppBarProps = {
  /** Shown on signed-in screens, so it is clear whose account is open. */
  email?: string;
  links?: readonly AppLink[];
  /** Lines the bar up with a page laid out in the 1200px column. */
  aligned?: boolean;
};

export function AppBar({ email, links = [], aligned = false }: AppBarProps) {
  // Only visitors are offered sign-in, and signed-out screens pass no links.
  const signedIn = links.length > 0 && links.every(({ href }) => href !== "/sign-in");

  return (
    <header
      className={`flex flex-wrap items-center gap-x-6 gap-y-2 border-b py-1 text-sm ${
        aligned ? "px-4 split:px-[max(1.5rem,calc((100%-1200px)/2+1.5rem))]" : "px-6"
      }`}
    >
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
