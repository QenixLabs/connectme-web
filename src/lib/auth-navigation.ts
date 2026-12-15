import type { User } from "@/stores/auth-store";

const ROLE_HOME: Record<string, string> = {
  talent: "/talent/dashboard",
  recruiter: "/recruiter/dashboard",
  provider: "/provider/dashboard",
  admin: "/admin/dashboard",
};

export function getAuthenticatedRedirectPath(
  user: User,
  redirect?: string | null,
): string {
  const onboardingComplete =
    user.onboarding_completed || user.onboarding_exempted;

  if (!onboardingComplete) {
    if (user.role === "provider") return "/provider/onboarding";
    return user.role === "recruiter"
      ? "/auth/recruiter/signup?resume=1"
      : "/auth/talent/signup?resume=1";
  }

  if (
    redirect &&
    redirect.startsWith("/") &&
    !redirect.startsWith("/auth/talent/signup") &&
    !redirect.startsWith("/auth/recruiter/signup")
  ) {
    return redirect;
  }

  return user.role === "talent" && user.username
    ? `/talent/${user.username}`
    : ROLE_HOME[user.role] ?? "/";
}
