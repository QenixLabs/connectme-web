"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, LockKeyhole, MailCheck, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TalentProfileView } from "@/components/talent-profile/TalentProfileView";
import { useAuthStore } from "@/providers/auth-store-provider";
import { authApi } from "@/lib/api/auth";
import { getApiErrorMessage } from "@/lib/api/client";
import type { Award, Credit, PortfolioApiResponse, TalentProfile } from "@/lib/api/talent";
import {
  profileClaimApi,
  type ClaimPreview,
} from "@/lib/api/profile-extraction";

const CLAIM_SESSION_KEY = "profile-claim-session";

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function recordValue(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function ProfileClaimPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const fetchUser = useAuthStore((state) => state.fetchUser);
  const [token, setToken] = useState("");
  const [claimSession, setClaimSession] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [preview, setPreview] = useState<ClaimPreview | null>(null);
  const [stage, setStage] = useState<"loading" | "preview" | "otp" | "setup" | "phone" | "error">("loading");
  const [otp, setOtp] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [recipientHint, setRecipientHint] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [profession, setProfession] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [usernameCheck, setUsernameCheck] = useState<{
    username: string;
    status: "checking" | "available" | "taken" | "error";
  }>({ username: "", status: "checking" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const usernameIsValid = /^[a-zA-Z0-9]{6,20}$/.test(username.trim());
  const displayedUsernameStatus = !usernameIsValid
    ? "invalid"
    : usernameCheck.username === username.trim()
      ? usernameCheck.status
      : "checking";

  const setInitialProfile = useCallback((value: ClaimPreview) => {
    const profile = value.profile;
    const location = recordValue(profile.location);
    const professions = Array.isArray(profile.professions)
      ? profile.professions.filter((item): item is string => typeof item === "string")
      : [];
    setUsername(stringValue(profile.username) || stringValue(value.suggestions.username));
    setFullName(stringValue(profile.full_legal_name));
    setCity(stringValue(location.city));
    setProfession(professions[0] ?? "");
  }, []);

  useEffect(() => {
    let active = true;
    const linkToken = window.location.hash.slice(1);
    const sessionToken = window.sessionStorage.getItem(CLAIM_SESSION_KEY) ?? "";
    const load = async () => {
      try {
        if (linkToken) {
          setToken(linkToken);
          const result = await profileClaimApi.preview(linkToken);
          if (!active) return;
          setPreview(result);
          setStage("preview");
          setInitialProfile(result);
          return;
        }
        if (sessionToken) {
          const result = await profileClaimApi.sessionPreview(sessionToken);
          if (!active) return;
          setClaimSession(sessionToken);
          setVerifiedEmail(result.verified_email ?? "");
          setPreview(result);
          setStage("setup");
          setInitialProfile(result);
          return;
        }
        if (active) {
          setError("This private claim link is missing or expired. Ask the administrator to send a new one.");
          setStage("error");
        }
      } catch (loadError) {
        if (!active) return;
        setError(getApiErrorMessage(loadError, "This private claim link is invalid or expired."));
        setStage("error");
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [setInitialProfile]);

  useEffect(() => {
    const candidate = username.trim();
    if (!/^[a-zA-Z0-9]{6,20}$/.test(candidate)) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      void authApi
        .checkUsername(candidate)
        .then(({ available }) => {
          if (active) {
            setUsernameCheck({ username: candidate, status: available ? "available" : "taken" });
          }
        })
        .catch(() => {
          if (active) setUsernameCheck({ username: candidate, status: "error" });
        });
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [username]);

  const preparedProfile = useMemo(() => {
    if (!preview) return null;
    const profileData = preview.profile;
    const skills = Array.isArray(profileData.skills)
      ? profileData.skills.flatMap((value, index) => {
          const skill = recordValue(value);
          if (typeof skill.name !== "string") return [];
          return [{
            name: skill.name,
            proficiency: skill.proficiency as "beginner" | "intermediate" | "advanced" | "expert" | undefined,
            order: typeof skill.order === "number" ? skill.order : index,
          }];
        })
      : [];
    return {
      ...profileData,
      _id: "claim-preview",
      user_id: "claim-preview",
      username: stringValue(profileData.username) || "profile-preview",
      skills,
      created_at: "",
      updated_at: "",
    } as TalentProfile;
  }, [preview]);

  const credits = useMemo<Credit[]>(() => {
    if (!preview) return [];
    return preview.experience_entries.flatMap((entry, order) => {
      if (entry.type !== "credit") return [];
      return [{
        _id: `claim-credit-${order}`,
        user_id: "claim-preview",
        type: "credit",
        project_name: stringValue(entry.project_name) || undefined,
        role_played: stringValue(entry.role_played) || undefined,
        platform: stringValue(entry.platform) || undefined,
        director: stringValue(entry.director) || undefined,
        year: typeof entry.year === "number" ? entry.year : undefined,
        credit_url: stringValue(entry.credit_url) || undefined,
        description: stringValue(entry.description) || undefined,
        media_url: stringValue(entry.media_url) || undefined,
        order,
        created_at: "",
      }];
    });
  }, [preview]);

  const awards = useMemo<Award[]>(() => {
    if (!preview) return [];
    return preview.experience_entries.flatMap((entry, order) => {
      if (entry.type !== "award" || typeof entry.title !== "string" || !entry.title.trim()) return [];
      return [{
        _id: `claim-award-${order}`,
        user_id: "claim-preview",
        type: "award",
        title: entry.title,
        awarding_body: stringValue(entry.organization),
        year: typeof entry.year === "number" ? entry.year : undefined,
        description: stringValue(entry.description) || undefined,
        media_url: stringValue(entry.media_url) || undefined,
        proof_url: stringValue(entry.proof_url) || undefined,
        credit_url: stringValue(entry.credit_url) || undefined,
        order,
        created_at: "",
      }];
    });
  }, [preview]);

  const portfolioItems = useMemo<PortfolioApiResponse[]>(() => {
    if (!preview) return [];
    return preview.portfolio_entries.flatMap((entry, index) => {
      if (typeof entry.url !== "string") return [];
      const mediaTypes = [
        "image",
        "video",
        "youtube",
        "instagram",
        "link",
        "document",
      ] as const;
      const mediaType = mediaTypes.find((type) => type === entry.media_type) ?? "link";
      const category =
        entry.category === "personal" || entry.category === "intro" ? entry.category : "work";
      return [{
        id: `claim-portfolio-${index}`,
        type: mediaType,
        category,
        url: entry.url,
        title: stringValue(entry.title) || undefined,
        description: stringValue(entry.description) || undefined,
      }];
    });
  }, [preview]);

  const otherExperience = preview?.experience_entries.filter(
    (entry) => entry.type !== "credit" && entry.type !== "award",
  ) ?? [];

  const requestOtp = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await profileClaimApi.sendOtp(token);
      setRecipientHint(result.recipient_hint);
      setStage("otp");
      toast.success("Email verification code sent.");
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Could not send the verification code."));
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await profileClaimApi.verifyOtp(token, otp.trim());
      window.sessionStorage.setItem(CLAIM_SESSION_KEY, result.claim_session_token);
      window.history.replaceState(null, "", window.location.pathname);
      setClaimSession(result.claim_session_token);
      setVerifiedEmail(result.verified_email);
      setStage("setup");
    } catch (verifyError) {
      setError(getApiErrorMessage(verifyError, "The verification code is invalid or expired."));
    } finally {
      setBusy(false);
    }
  };

  const completeClaim = async () => {
    if (!claimSession || !verifiedEmail) return;
    setBusy(true);
    setError("");
    try {
      if (!phone.trim()) {
        throw new Error("Please enter your phone number to claim this profile.");
      }
      const usernameCandidate = username.trim();
      if (!/^[a-zA-Z0-9]{6,20}$/.test(usernameCandidate)) {
        throw new Error("Choose a 6-20 character username using letters and numbers.");
      }
      setUsernameCheck({ username: usernameCandidate, status: "checking" });
      let usernameAvailability: { available: boolean };
      try {
        usernameAvailability = await authApi.checkUsername(usernameCandidate);
      } catch (availabilityError) {
        setUsernameCheck({ username: usernameCandidate, status: "error" });
        throw availabilityError;
      }
      if (!usernameAvailability.available) {
        setUsernameCheck({ username: usernameCandidate, status: "taken" });
        throw new Error("That username is not available. Choose another one.");
      }
      setUsernameCheck({ username: usernameCandidate, status: "available" });
      await profileClaimApi.complete({
        claim_session_token: claimSession,
        password,
        username: usernameCandidate,
        full_legal_name: fullName,
        phone,
        location_city: city,
        profession: profession || undefined,
        accepted_terms: acceptedTerms,
      });
      window.sessionStorage.removeItem(CLAIM_SESSION_KEY);
      await login(verifiedEmail, password);
      setStage("phone");
      try {
        await authApi.sendPhoneOtp(phone);
        setPhoneOtpSent(true);
        toast.success("Phone verification code sent.");
      } catch (sendError) {
        setError(getApiErrorMessage(sendError, "Your profile is claimed, but we couldn't send the phone verification code. Try again."));
      }
    } catch (completeError) {
      setError(getApiErrorMessage(completeError, "Could not finish claiming this profile."));
    } finally {
      setBusy(false);
    }
  };

  const sendPhoneVerificationCode = async () => {
    setBusy(true);
    setError("");
    try {
      await authApi.sendPhoneOtp(phone);
      setPhoneOtpSent(true);
      setPhoneOtp("");
      toast.success("Phone verification code sent.");
    } catch (sendError) {
      setError(getApiErrorMessage(sendError, "Could not send the phone verification code."));
    } finally {
      setBusy(false);
    }
  };

  const finishOnboarding = async () => {
    setBusy(true);
    setError("");
    try {
      await authApi.completeOnboarding();
      await fetchUser();
      toast.success("Profile claimed. Welcome to Morporfiil.");
      router.replace("/talent/dashboard");
    } catch (finishError) {
      setError(getApiErrorMessage(finishError, "Phone verified, but account setup couldn't finish. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const verifyPhone = async () => {
    setBusy(true);
    setError("");
    try {
      await authApi.verifyPhoneOtp(phone, phoneOtp.trim());
      setPhoneVerified(true);
      await authApi.completeOnboarding();
      await fetchUser();
      toast.success("Profile claimed. Welcome to Morporfiil.");
      router.replace("/talent/dashboard");
    } catch (verifyError) {
      setError(getApiErrorMessage(verifyError, "Could not verify your phone or finish account setup."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background pb-12 text-foreground">
      <header className="border-b bg-card px-4 py-4">
        <div className="mx-auto flex max-w-5xl items-center gap-2 text-sm font-semibold">
          <LockKeyhole className="size-4 text-primary" />
          Private talent profile preview
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {stage === "loading" && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading private preview…
          </div>
        )}

        {preparedProfile && (
          <>
            <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4 text-sm text-blue-900">
              This prepared profile is private and is visible only to someone with this invitation link. Review the details below before claiming.
            </div>
            <TalentProfileView
              profile={preparedProfile}
              portfolioItems={portfolioItems}
              credits={credits}
              testimonials={[]}
              awards={awards}
              viewerRole={null}
              previewMode
            />
            {otherExperience.length > 0 && (
              <section className="rounded-xl border bg-card p-5">
                <h2 className="font-semibold">Other extracted experience</h2>
                <ul className="mt-3 space-y-3">
                  {otherExperience.map((entry, index) => (
                    <li key={`${String(entry.type)}-${index}`} className="border-b pb-3 last:border-0">
                      <p className="font-medium">{stringValue(entry.title) || stringValue(entry.project_name) || String(entry.type)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[entry.organization, entry.institution, entry.trainer, entry.year]
                          .filter((value) => value != null && value !== "")
                          .map(String)
                          .join(" · ")}
                      </p>
                      {typeof entry.description === "string" && <p className="mt-1 text-sm">{entry.description}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {stage === "preview" && (
          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-start gap-3">
              <UserRoundCheck className="mt-0.5 size-5 text-primary" />
              <div>
                <h2 className="font-semibold">Claim this profile</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Claiming starts email verification. You will set your password, accept the terms, and complete any missing account details before continuing.
                </p>
                <Button className="mt-4" disabled={busy} onClick={() => void requestOtp()}>
                  {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <MailCheck className="mr-2 size-4" />}
                  Claim this profile
                </Button>
              </div>
            </div>
          </section>
        )}

        {stage === "otp" && (
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Verify the invitation email</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter the one-time code sent to {recipientHint || "the email address associated with this invitation"}.
            </p>
            <div className="mt-4 flex max-w-md gap-2">
              <Input value={otp} onChange={(event) => setOtp(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" />
              <Button disabled={busy || otp.trim().length !== 6} onClick={() => void verifyOtp()}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : "Verify"}
              </Button>
            </div>
            <Button className="mt-3" variant="link" disabled={busy} onClick={() => void requestOtp()}>
              Resend code
            </Button>
          </section>
        )}

        {stage === "setup" && (
          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-5 text-emerald-600" />
              <div>
                <h2 className="font-semibold">Finish setting up your account</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Email verified: <span className="font-medium text-foreground">{verifiedEmail}</span>. Your profile remains private until you choose otherwise.
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <FormField label="Profile username" value={username} onChange={setUsername} required />
              <FormField label="Full legal name" value={fullName} onChange={setFullName} required />
              <FormField label="Phone number" value={phone} onChange={setPhone} placeholder="+919876543210" required />
              <FormField label="City" value={city} onChange={setCity} required />
              {(!Array.isArray(preview?.profile.professions) || preview.profile.professions.length === 0) && (
                <FormField label="Profession" value={profession} onChange={setProfession} required />
              )}
              <FormField label="New password" value={password} onChange={setPassword} type="password" placeholder="8+ characters, upper/lowercase and number" required />
            </div>
            <p aria-live="polite" className="mt-2 text-sm text-muted-foreground">
              {displayedUsernameStatus === "checking" && "Checking username availability…"}
              {displayedUsernameStatus === "available" && "Username is available."}
              {displayedUsernameStatus === "taken" && "Username is already taken."}
              {displayedUsernameStatus === "invalid" && "Use 6-20 letters and numbers for the username."}
              {displayedUsernameStatus === "error" && "Could not check username availability. Try again."}
            </p>
            <label className="mt-5 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-1" />
              <span>
                I accept the <Link className="font-medium underline" href="/terms" target="_blank">Terms of Service</Link> and <Link className="font-medium underline" href="/privacy" target="_blank">Privacy Policy</Link>, and approve this profile for my account.
              </span>
            </label>
            <Button className="mt-5" disabled={busy || !acceptedTerms || displayedUsernameStatus !== "available"} onClick={() => void completeClaim()}>
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <UserRoundCheck className="mr-2 size-4" />}
              Claim profile and create account
            </Button>
          </section>
        )}

        {stage === "phone" && (
          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-5 text-emerald-600" />
              <div>
                <h2 className="font-semibold">Verify your phone to finish</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your profile is claimed. Verify {phone} once to finish setting up your account and continue to your dashboard.
                </p>
              </div>
            </div>
            {!phoneVerified && phoneOtpSent && (
              <div className="mt-4 flex max-w-md gap-2">
                <Input
                  value={phoneOtp}
                  onChange={(event) => setPhoneOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="6-digit code"
                />
                <Button disabled={busy || phoneOtp.trim().length !== 6} onClick={() => void verifyPhone()}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : "Verify"}
                </Button>
              </div>
            )}
            {phoneVerified ? (
              <Button className="mt-4" disabled={busy} onClick={() => void finishOnboarding()}>
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Continue to dashboard
              </Button>
            ) : (
              <Button
                className="mt-4"
                variant={phoneOtpSent ? "link" : "default"}
                disabled={busy}
                onClick={() => void sendPhoneVerificationCode()}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {phoneOtpSent ? "Resend code" : "Send verification code"}
              </Button>
            )}
          </section>
        )}

        {stage === "error" && (
          <section className="rounded-xl border bg-card p-6 text-center">
            <h1 className="text-xl font-semibold">Invitation unavailable</h1>
            <p className="mt-2 text-sm text-muted-foreground">Ask the administrator to generate and send a fresh private claim link.</p>
          </section>
        )}
        {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      </div>
    </main>
  );
}

function FormField({
  label,
  value,
  onChange,
  required = false,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <Input
        className="mt-2"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        type={type}
        placeholder={placeholder}
        required={required}
        autoComplete={type === "password" ? "new-password" : undefined}
      />
    </label>
  );
}
