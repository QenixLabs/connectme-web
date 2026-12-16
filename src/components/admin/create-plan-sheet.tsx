"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Plus, X, Check, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { plansApi, type CreatePlanInput } from "@/lib/api/plans";
import { toast } from "sonner";
import { PermissionSelector } from "@/components/admin/permission-selector";

const schema = z.object({
  key: z.string().min(1, "Key is required").max(64).regex(/^[a-z0-9_]+$/, "Lowercase letters, numbers, underscores only"),
  family_key: z
    .string()
    .max(64)
    .regex(/^[a-z0-9_]+$/, "Lowercase letters, numbers, underscores only")
    .optional()
    .or(z.literal("")),
  display_name: z.string().min(1, "Display name is required").max(100),
  description: z.string().min(1, "Description is required").max(500),
  monthly_price: z.number().min(0, "Price must be at least 0"),
  yearly_price: z.number().min(0, "Price must be at least 0"),
  features: z.array(z.string()).max(20),
  permissions: z.array(z.string().min(1, "Permission cannot be empty")).max(50),
  is_active: z.boolean(),
  is_popular: z.boolean(),
  target_role: z.enum(["talent", "recruiter", "provider", "both"]),
  message_quota_limit: z.number().min(0, "Limit must be at least 0").nullable(),
  campaign_quota_limit: z.number().min(0, "Limit must be at least 0").nullable(),
  max_images: z.number().min(0, "Limit must be at least 0").nullable(),
  max_videos: z.number().min(0, "Limit must be at least 0").nullable(),
  sort_order: z.number().min(0, "Sort order must be at least 0"),
});

type FormValues = z.infer<typeof schema>;

function numberOrNull(value: string): number | null {
  return value === "" ? null : Number(value);
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } }; message?: string };
  return err.response?.data?.message ?? err.message ?? fallback;
}

interface CreatePlanSheetProps {
  onSuccess: () => void;
}

export function CreatePlanSheet({ onSuccess }: CreatePlanSheetProps) {
  const [open, setOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      key: "",
      family_key: "",
      display_name: "",
      description: "",
      monthly_price: 0,
      yearly_price: 0,
      features: [],
      permissions: [],
      is_active: true,
      is_popular: false,
      target_role: "both",
      message_quota_limit: null,
      campaign_quota_limit: null,
      max_images: null,
      max_videos: null,
      sort_order: 0,
    },
  });
  const targetRole = useWatch({ control: form.control, name: "target_role" });
  const planBenefits = useWatch({ control: form.control, name: "features" });

  const handleAddFeature = () => {
    const current = form.getValues("features");
    form.setValue("features", [...current, ""], { shouldValidate: true });
  };

  const handleRemoveFeature = (index: number) => {
    const current = form.getValues("features");
    form.setValue("features", current.filter((_, i) => i !== index), { shouldValidate: true });
  };

  const onSubmit = async (values: FormValues) => {
    setIsSaving(true);
    try {
      const payload: CreatePlanInput = {
        key: values.key.trim().toLowerCase(),
        family_key: values.family_key?.trim().toLowerCase() || undefined,
        display_name: values.display_name.trim(),
        description: values.description.trim(),
        monthly_price: Math.round(values.monthly_price),
        yearly_price: Math.round(values.yearly_price),
        features: values.features.map((f) => f.trim()).filter(Boolean),
        permissions: values.permissions.map((p) => p.trim()).filter(Boolean),
        is_active: values.is_active,
        is_popular: values.is_popular,
        target_role: values.target_role,
        message_quota_limit: values.message_quota_limit ?? undefined,
        campaign_quota_limit: values.campaign_quota_limit ?? undefined,
        max_images: values.max_images ?? undefined,
        max_videos: values.max_videos ?? undefined,
        sort_order: values.sort_order,
      };

      await plansApi.createPlan(payload);
      toast.success("Plan created");
      setOpen(false);
      onSuccess();
      form.reset();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to create plan"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="sm" className="gap-1">
          <PlusCircle className="w-3.5 h-3.5" />
          Create Plan
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto p-4 sm:max-w-md sm:p-5">
        <SheetHeader className="border-b border-border/70 p-0 pb-4 pr-8">
          <SheetTitle className="font-[family-name:var(--font-playfair)]">
            Create new plan
          </SheetTitle>
        </SheetHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <FormField
              control={form.control}
              name="key"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Plan Key</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      className="h-9 text-sm"
                      onBlur={(e) => {
                        field.onBlur();
                        const familyKey = form.getValues("family_key");
                        if (!familyKey && e.target.value) {
                          form.setValue("family_key", e.target.value.trim().toLowerCase());
                        }
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="family_key"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Family Key</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" />
                  </FormControl>
                  <p className="text-[10px] text-muted-foreground">
                    Groups plan versions together. Defaults to plan key if empty.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="display_name"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Display Name</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-9 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} className="text-sm min-h-[80px] resize-none" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="monthly_price"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs">Monthly Price (paise)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        {...field}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                        className="h-9 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="yearly_price"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs">Yearly Price (paise)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        {...field}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                        className="h-9 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="target_role"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Target Role</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-9 text-sm w-full">
                        <SelectValue placeholder="Select role" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="talent" className="text-sm">Talent Only</SelectItem>
                      <SelectItem value="recruiter" className="text-sm">Recruiter Only</SelectItem>
                      <SelectItem value="provider" className="text-sm">Provider Only</SelectItem>
                      <SelectItem value="both" className="text-sm">Both</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sort_order"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Sort Order</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      {...field}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                      className="h-9 text-sm"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <FormLabel className="text-xs">Plan benefits</FormLabel>
                  <p className="text-[11px] text-muted-foreground">
                    Pricing-card copy shown to users.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  onClick={handleAddFeature}
                  disabled={planBenefits.length >= 20}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add benefit
                </Button>
              </div>
              <div className="space-y-2">
                {planBenefits.map((feature, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <Check className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <Input
                      value={feature}
                      onChange={(e) => {
                        const current = form.getValues("features");
                        current[idx] = e.target.value;
                        form.setValue("features", current, { shouldValidate: true });
                      }}
                      className="h-8 text-xs flex-1"
                      placeholder="e.g. Priority support"
                      aria-label={`Plan benefit ${idx + 1}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                      onClick={() => handleRemoveFeature(idx)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
                {planBenefits.length === 0 && (
                  <p className="text-xs text-muted-foreground italic">No features added.</p>
                )}
              </div>
              <p className="text-right text-[10px] text-muted-foreground">
                {planBenefits.length}/20 benefits
              </p>
              {form.formState.errors.features && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.features.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="message_quota_limit"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs">Message Quota</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        value={field.value ?? ""}
                        onChange={(e) => field.onChange(numberOrNull(e.target.value))}
                        className="h-9 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="campaign_quota_limit"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs">Campaign Quota</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        value={field.value ?? ""}
                        onChange={(e) => field.onChange(numberOrNull(e.target.value))}
                        className="h-9 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="max_images"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs">Max Images</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        value={field.value ?? ""}
                        onChange={(e) => field.onChange(numberOrNull(e.target.value))}
                        className="h-9 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="max_videos"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs">Max Videos</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        value={field.value ?? ""}
                        onChange={(e) => field.onChange(numberOrNull(e.target.value))}
                        className="h-9 text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="permissions"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs">Feature access</FormLabel>
                  <p className="text-[11px] text-muted-foreground">
                    Role-specific permissions for gated app/API capabilities.
                  </p>
                  <FormControl>
                    <PermissionSelector
                      value={field.value ?? []}
                      onChange={field.onChange}
                      role={targetRole}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="is_active"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm">Active</FormLabel>
                    <p className="text-[10px] text-muted-foreground">
                      Inactive plans are hidden from the pricing page
                    </p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="is_popular"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm">Most Popular</FormLabel>
                    <p className="text-[10px] text-muted-foreground">
                      Badge shown on the pricing card. Only one plan per role can be popular.
                    </p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Creating...
                </>
              ) : (
                "Create Plan"
              )}
            </Button>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
