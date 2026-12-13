import type { Metadata } from "next";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireUser } from "@/lib/auth/require-user";
import { getProfile } from "@/lib/db/profile";
import { emptyProfile } from "@/lib/profile/empty";

export const metadata: Metadata = { title: "Profile · ResumePro" };

const LINKS = [
  { href: "/applications", label: "Applications" },
  { href: "/account", label: "Account" },
] as const;

async function Profile() {
  const user = await requireUser();
  const stored = await getProfile(user.id);

  return (
    <>
      <AppBar email={user.email} links={LINKS} />
      {/* Keyed, so a kept-alive editor never carries over to another account. */}
      <ProfileEditor
        key={user.id}
        ownerId={user.id}
        initial={stored?.data ?? emptyProfile()}
        updatedAt={stored?.updatedAt.toISOString() ?? null}
      />
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <>
          <AppBar links={LINKS} />
          <PlaceholderRows wide />
        </>
      }
    >
      <Profile />
    </Suspense>
  );
}
