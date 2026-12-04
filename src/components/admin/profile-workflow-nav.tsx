import Link from "next/link";

const steps = [
  { label: "Extract profile", href: "/admin/profile-extraction" },
  { label: "Queue profiles", href: "/admin/profile-queue" },
  { label: "Manage invitations", href: "/admin/profile-invitations" },
] as const;

export function ProfileWorkflowNav({ activeStep }: { activeStep: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Profile workflow" className="flex flex-wrap gap-2">
      {steps.map((step, index) => {
        const active = index + 1 === activeStep;
        return (
          <Link
            key={step.href}
            href={step.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors ${
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <span className={`flex size-5 items-center justify-center rounded-full text-xs ${
              active ? "bg-primary-foreground/20" : "bg-muted"
            }`}>
              {index + 1}
            </span>
            {step.label}
          </Link>
        );
      })}
    </nav>
  );
}
