import type { Metadata } from "next";
import { ProfileClaimPage } from "@/components/profile-claims/profile-claim-page";

export const metadata: Metadata = {
  title: "Claim your Morporfiil profile",
  robots: { index: false, follow: false, noarchive: true },
};

export default function ClaimProfileRoute() {
  return <ProfileClaimPage />;
}
