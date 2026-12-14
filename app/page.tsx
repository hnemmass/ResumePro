import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-16">
      <h1 className="text-title font-semibold">ResumePro</h1>
      <p>A resume tailored to the job, with nothing made up.</p>
      <Link className={buttonVariants({ className: "min-h-11 self-start" })} href="/sign-in">
        Sign in
      </Link>
      <Link className="flex min-h-11 items-center self-start underline" href="/privacy">
        Privacy
      </Link>
    </main>
  );
}
