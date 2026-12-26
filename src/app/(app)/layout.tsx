import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { TopBar } from "@/components/top-bar";
import { isReviewerRole } from "@/lib/id-status";
import { reviewCounts } from "@/lib/observations";
import { moderationWaiting } from "@/lib/moderation";
import { MediaGuard } from "@/components/media-guard";
import { PageTrail } from "@/components/back-button";
import { HomeBackGuard } from "@/components/tab-history";
import { Suspense } from "react";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const member = await getCurrentMember();
  if (!member.name) redirect("/welcome");
  // Researchers and admins see a Review link with how many sightings wait for them (Needs ID + Named); the admin
  // also sees waiting reports. Both are asked at the same time.
  const [review, reportsWaiting] = await Promise.all([
    isReviewerRole(member.role) ? reviewCounts().catch(() => null) : Promise.resolve(undefined),
    member.role === "admin" ? moderationWaiting().catch(() => 0) : Promise.resolve(0),
  ]);
  const reviewWaiting = review === undefined ? null : review ? review["needs-id"] + review.named : 0;

  return (
    <>
      <TopBar member={member} reviewWaiting={reviewWaiting} reportsWaiting={reportsWaiting} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <MediaGuard />
      <Suspense>
        <PageTrail />
      </Suspense>
      <HomeBackGuard />
    </>
  );
}
