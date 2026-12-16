"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const PERMISSION_KEYS = [
  { value: "campaign-creation", label: "Campaign creation", role: "recruiter" },
  { value: "campaign-analytics", label: "Campaign analytics", role: "recruiter" },
  { value: "campaign-export", label: "Campaign export", role: "recruiter" },
  { value: "portfolio-media-upload", label: "Portfolio media upload", role: "talent" },
  { value: "public-profile-portfolio", label: "Public profile / portfolio", role: "talent" },
  { value: "shortlist-campaign-talent", label: "Shortlist campaign talent", role: "recruiter" },
  { value: "save-campaign", label: "Save / apply to campaign", role: "talent" },
  { value: "bulk-campaign-invite", label: "Bulk campaign invite", role: "recruiter" },
  { value: "team-collaboration", label: "Team collaboration", role: "recruiter" },
] as const;

export type PlanTargetRole = "talent" | "recruiter" | "provider" | "both";

interface PermissionSelectorProps {
  value: string[];
  onChange: (value: string[]) => void;
  role: PlanTargetRole;
}

const ROLE_LABELS: Record<PlanTargetRole, string> = {
  talent: "Talent",
  recruiter: "Recruiter",
  provider: "Provider",
  both: "Shared",
};

function permissionKeyForName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function permissionName(permission: string): string {
  return permission
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function PermissionSelector({ value, onChange, role }: PermissionSelectorProps) {
  const [custom, setCustom] = useState("");
  const idPrefix = useId();
  const customKey = permissionKeyForName(custom);
  const permissions = PERMISSION_KEYS.filter(
    (permission) => role === "both" || permission.role === role,
  );

  const retainedPermissions = value.filter(
    (permission) => !permissions.some((item) => item.value === permission),
  );

  const updateVisiblePermissions = (nextVisiblePermissions: string[]) => {
    onChange([...retainedPermissions, ...nextVisiblePermissions]);
  };

  const toggle = (permission: string) => {
    const visibleValue = value.filter((item) =>
      permissions.some((option) => option.value === item),
    );
    updateVisiblePermissions(
      visibleValue.includes(permission)
        ? visibleValue.filter((item) => item !== permission)
        : [...visibleValue, permission],
    );
  };

  const addCustom = () => {
    if (!customKey || value.includes(customKey)) return;
    onChange([...value, customKey]);
    setCustom("");
  };

  const customPermissions = value.filter(
    (permission) => !PERMISSION_KEYS.some((item) => item.value === permission),
  );
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">{ROLE_LABELS[role]} permissions</p>
        <span className="text-[10px] text-muted-foreground">
          {permissions.length} available
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2">
        {permissions.map((permission) => (
          <div key={permission.value} className="flex items-center space-x-2">
            <Checkbox
              id={`${idPrefix}-${permission.value}`}
              checked={value.includes(permission.value)}
              onCheckedChange={() => toggle(permission.value)}
            />
            <label
              htmlFor={`${idPrefix}-${permission.value}`}
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              {permission.label}
            </label>
          </div>
        ))}
        {permissions.length === 0 && (
          <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            No provider-specific feature permissions are configured yet.
          </p>
        )}
      </div>

      <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
        <div className="space-y-1">
          <p className="text-xs font-medium">Add a {ROLE_LABELS[role].toLowerCase()} capability</p>
          <p className="text-[11px] text-muted-foreground">
            Enter a name; we&apos;ll create a matching permission key.
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustom();
              }
            }}
            placeholder="e.g. Priority support"
            className="h-9 text-sm"
            aria-label={`New ${ROLE_LABELS[role].toLowerCase()} capability name`}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addCustom}
            disabled={!customKey || value.includes(customKey)}
            className="h-9 shrink-0 gap-1.5"
          >
            <Plus className="size-3.5" />
            Add
          </Button>
        </div>
        {customKey && (
          <p aria-live="polite" className="text-[11px] text-muted-foreground">
            Permission key: <code className="font-mono text-foreground">{customKey}</code>
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          A new key only grants access after matching feature checks are added to the app/API.
        </p>
        {customPermissions.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3">
            {customPermissions.map((permission) => (
              <span
                key={permission}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs"
              >
                <span>{permissionName(permission)}</span>
                <code className="text-[10px] text-muted-foreground">{permission}</code>
                <button
                  type="button"
                  aria-label={`Remove ${permission} permission`}
                  onClick={() => onChange(value.filter((item) => item !== permission))}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
