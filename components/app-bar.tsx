import Link from "next/link";

type AppBarProps = {
  /** Shown on signed-in screens, so it is clear whose account is open. */
  email?: string;
  links?: readonly { href: "/applications" | "/account" | "/profile"; label: string }[];
};

export function AppBar({ email, links = [] }: AppBarProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-6 py-1 text-sm">
      <span className="mr-auto py-3 font-semibold">ResumePro</span>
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
