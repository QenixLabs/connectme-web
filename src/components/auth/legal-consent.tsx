"use client";

import Link from "next/link";

export function LegalConsent({
  checked,
  onChange,
  error,
  className = "",
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="flex items-start gap-2 text-xs leading-5 text-foreground">
        <input
          type="checkbox"
          required
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "legal-consent-error" : undefined}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span>
          I agree to the{" "}
          <Link href="/terms" className="font-semibold text-primary underline underline-offset-2">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-semibold text-primary underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      {error ? (
        <p id="legal-consent-error" className="mt-1 text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
