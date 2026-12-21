import type { Metadata } from "next";
import { Suspense } from "react";
import { AppBar, SIGNED_IN_LINKS } from "@/components/app-bar";
import { PlaceholderRows } from "@/components/placeholder-rows";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireUser } from "@/lib/auth/require-user";
import { getProfile } from "@/lib/db/profile";
import { emptyProfile } from "@/lib/profile/empty";
import { hasPaidPlan } from "@/lib/billing/paid";

export const metadata: Metadata = { title: "Profile · ResumePro" };


async function Profile() {
  const user = await requireUser();
  const [stored, paid] = await Promise.all([getProfile(user.id), hasPaidPlan(user)]);

  return (
    <>
      {/* Keyed, so a kept-alive editor never carries over to another account. */}
      <ProfileEditor
        key={user.id}
        ownerId={user.id}
        email={user.email}
        links={SIGNED_IN_LINKS}
        canTailor={paid}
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
          <AppBar links={SIGNED_IN_LINKS} current="/profile" />
          <PlaceholderRows wide />
        </>
      }
    >
      <Profile />
    </Suspense>
  );
}
