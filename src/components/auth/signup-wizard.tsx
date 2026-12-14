"use client";

import { useState, useCallback, useEffect } from "react";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, AnimatePresence } from "motion/react";
import { ArrowRight, ArrowLeft, BriefcaseBusiness, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { authApi } from "@/lib/api";
import { toastFormError } from "@/lib/form-feedback";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { StepIndicator } from "@/components/ui/step-indicator";
import { RoleSelectionStep } from "@/components/auth/steps/role-selection-step";
import { PersonalInfoStep } from "@/components/auth/steps/personal-info-step";
import { ProfessionalProfileStep } from "@/components/auth/steps/professional-profile-step";
import { VerificationStep } from "@/components/auth/steps/verification-step";
import { LegalConsent } from "@/components/auth/legal-consent";
import { credentialsSchema, type SignupFormValues } from "@/lib/validations/auth.schema";

const STEPS = [
  { label: "Join as", description: "Your role" },
  { label: "Personal", description: "Account details" },
  { label: "Professional", description: "Your profile" },
];

const stepVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 30 : -30, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -30 : 30, opacity: 0 }),
};

export function SignupWizard({
  initialRole = "talent",
  roleLocked = false,
}: {
  initialRole?: "talent" | "recruiter";
  roleLocked?: boolean;
}) {
  const minStep = roleLocked ? 2 : 1;
  const [step, setStep] = useState<1 | 2 | 3>(minStep);
  const [showOtp, setShowOtp] = useState(false);
  const [direction, setDirection] = useState(1);
  const [apiError, setApiError] = useState<string | null>(null);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [legalError, setLegalError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [step, showOtp]);

  const form = useForm<SignupFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(credentialsSchema) as any,
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      verification_method: "email",
      role: initialRole,
      username: "",
      profession: "Actor",
      creator_link: "",
      companyName: "",
      companyWebsite: "",
      companySize: "",
    },
    mode: "onChange",
  });

  const role = form.watch("role");

  const goTo = useCallback(
    (next: number) => {
      setDirection(next > step ? 1 : -1);
      setStep(next as 1 | 2 | 3);
    },
    [step],
  );

  const handleNext = useCallback(async () => {
    setApiError(null);

    if (step === 1) {
      const ok = await form.trigger(["role"]);
      if (!ok) {
        toastFormError(form.formState.errors);
        return;
      }
      goTo(2);
    } else if (step === 2) {
      const ok = await form.trigger(["name", "email", "phone", "password", "confirmPassword"]);
      if (!ok) {
        toastFormError(form.formState.errors);
        return;
      }
      goTo(3);
    } else if (step === 3) {
      const fields =
        role === "talent"
          ? (["username", "profession"] as const)
          : (["companyName", "companySize"] as const);
      const ok = await form.trigger(fields as Parameters<typeof form.trigger>[0]);
      if (!ok) {
        toastFormError(form.formState.errors);
        return;
      }

      const values = form.getValues();
      let profileFieldsValid = true;
      const profileErrors: string[] = [];
      if (role === "talent") {
        if (!values.username.trim()) {
          form.setError("username", { type: "required", message: "Username is required" });
          profileErrors.push("Username is required");
          profileFieldsValid = false;
        } else if (!/^[a-zA-Z0-9]{6,20}$/.test(values.username.trim())) {
          form.setError("username", { type: "validate", message: "Use 6-20 letters or numbers" });
          profileErrors.push("Use 6-20 letters or numbers for your username");
          profileFieldsValid = false;
        } else {
          form.clearErrors("username");
        }

        if (!values.profession.trim()) {
          form.setError("profession", { type: "required", message: "Please select a profession" });
          profileErrors.push("Please select a profession");
          profileFieldsValid = false;
        } else {
          form.clearErrors("profession");
        }
      } else {
        if (!values.companyName.trim()) {
          form.setError("companyName", { type: "required", message: "Company name is required" });
          profileErrors.push("Company name is required");
          profileFieldsValid = false;
        } else {
          form.clearErrors("companyName");
        }
        if (!values.companySize) {
          form.setError("companySize", { type: "required", message: "Please select company size" });
          profileErrors.push("Please select your company size");
          profileFieldsValid = false;
        } else {
          form.clearErrors("companySize");
        }
        if (values.companyWebsite && !/^https?:\/\//i.test(values.companyWebsite.trim())) {
          form.setError("companyWebsite", { type: "validate", message: "Enter a valid URL" });
          profileErrors.push("Enter a valid company website URL");
          profileFieldsValid = false;
        } else {
          form.clearErrors("companyWebsite");
        }
      }
      if (!profileFieldsValid) {
        toast.error(profileErrors[0] ?? "Please complete the highlighted fields.");
        return;
      }
      if (role === "talent") {
        try {
          const usernameResult = await authApi.checkUsername(values.username);
          if (!usernameResult.available) {
            form.setError("username", {
              type: "validate",
              message: "Username already taken",
            });
            toast.error("Username already taken");
            return;
          }
        } catch {
          const message = "Could not check username availability. Please try again.";
          setApiError(message);
          toast.error(message);
          return;
        }
      }
      if (role === "talent" && values.profession === "Influencer" && !values.creator_link) {
        form.setError("creator_link", {
          type: "required",
          message: "Creator link is required for Influencers",
        });
        toast.error("Creator link is required for Influencers");
        return;
      }
      form.clearErrors("creator_link");

      if (!legalAccepted) {
        setLegalError("Please accept the Terms of Service and Privacy Policy to continue.");
        return;
      }
      setLegalError(null);
      setSignupLoading(true);
      try {
        await authApi.signup({
          name: values.name,
          email: values.email,
          password: values.password,
          phone: `+91${values.phone}`,
          role: values.role,
          verification_method: "email",
          terms_accepted: true,
          username: role === "talent" ? values.username : undefined,
          profession: role === "talent" ? values.profession : undefined,
          creator_link: role === "talent" ? values.creator_link || undefined : undefined,
          company_name: role === "recruiter" ? values.companyName : undefined,
          company_website:
            role === "recruiter" && values.companyWebsite
              ? values.companyWebsite
              : undefined,
          company_size: role === "recruiter" ? values.companySize : undefined,
        });
        setSignupEmail(values.email);
        setShowOtp(true);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        const message = e.response?.data?.message || "Signup failed. Please try again.";
        setApiError(message);
        toast.error(message);
      } finally {
        setSignupLoading(false);
      }
    }
  }, [step, form, role, goTo, legalAccepted]);

  const handleBack = useCallback(() => {
    setApiError(null);
    if (step > minStep) goTo(step - 1);
  }, [step, goTo, minStep]);

  const handleOtpBack = useCallback(() => {
    setShowOtp(false);
    setApiError(null);
  }, []);

  const handleOtpVerified = useCallback(async () => {
    if (profilePhoto) {
      try {
        await authApi.uploadProfilePhoto(profilePhoto);
      } catch {
        // Photo upload failed — non-blocking, user can upload later from profile
      }
    }
  }, [profilePhoto]);

  if (showOtp) {
    return (
      <FormProvider {...form}>
        <VerificationStep
          signupEmail={signupEmail}
          onBack={handleOtpBack}
          onVerified={handleOtpVerified}
        />
      </FormProvider>
    );
  }

  return (
    <FormProvider {...form}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          handleNext();
        }}
      >
        <StepIndicator
          steps={roleLocked ? STEPS.slice(1) : STEPS}
          current={roleLocked ? step - 2 : step - 1}
          className="justify-center"
        />

        {roleLocked && (
          <div className="flex items-center justify-between rounded-xl border border-primary/15 bg-primary/[0.06] px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="grid size-7 place-items-center rounded-lg bg-primary/15 text-primary">
                <BriefcaseBusiness className="size-3.5" />
              </span>
              <span>
                Joining as <strong className="font-semibold text-foreground capitalize">{role}</strong>
              </span>
            </div>
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Step {step - minStep + 1} of {STEPS.length - 1}
            </span>
          </div>
        )}

        {apiError && (
          <Alert variant="destructive">
            <AlertDescription>{apiError}</AlertDescription>
          </Alert>
        )}

        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.25, 0.4, 0.25, 1] }}
          >
            {step === 1 && <RoleSelectionStep />}
            {step === 2 && <PersonalInfoStep />}
            {step === 3 && (
              <>
                <ProfessionalProfileStep onPhotoChange={setProfilePhoto} />
                <LegalConsent
                  checked={legalAccepted}
                  onChange={(checked) => {
                    setLegalAccepted(checked);
                    if (checked) setLegalError(null);
                  }}
                  error={legalError}
                  className="mt-4"
                />
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="flex gap-3">
          {step > minStep && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 rounded-xl text-sm font-medium"
              onClick={handleBack}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
              Back
            </Button>
          )}
          <Button
            type="submit"
            size="lg"
            className="h-11 flex-1 rounded-xl text-sm font-semibold"
            disabled={signupLoading}
          >
            {signupLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              <>
                {step === 3
                  ? role === "recruiter"
                    ? "Create recruiter account"
                    : "Create account"
                  : "Continue"}
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </>
            )}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
