"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { UnifiedAuthForm } from "@/components/auth/unified-auth-form";
import { RecruiterSignup } from "@/components/auth/recruiter-signup/recruiter-signup";
import { OnboardingFlow, RoleScreen } from "@/components/onboarding/onboarding-flow";

function AuthEntryContent() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  const role = searchParams.get("role");
  const googleSignup = searchParams.get("google_signup") === "1";
  const recruiterSignup = mode === "signup" && role === "recruiter";

  if (googleSignup) {
    const initialRole =
      role === "talent" || role === "recruiter" || role === "provider"
        ? role
        : undefined;
    return (
      <div className="app-shell onboarding-theme">
        <RoleScreen googleSignup initialRole={initialRole} />
      </div>
    );
  }
  if (recruiterSignup) return <RecruiterSignup isGoogleResume={searchParams.get("resume") === "1"} />;
  if (mode === "signup" && role !== "talent" && role !== "recruiter") {
    return (
      <div className="app-shell onboarding-theme">
        <RoleScreen googleSignup={googleSignup} />
      </div>
    );
  }
  return searchParams.has("mode") ? <UnifiedAuthForm /> : <OnboardingFlow />;
}

export function AuthEntry() {
  return (
    <Suspense fallback={<OnboardingFlow />}>
      <AuthEntryContent />
    </Suspense>
  );
}
