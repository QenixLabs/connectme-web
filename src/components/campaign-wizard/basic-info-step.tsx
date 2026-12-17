"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { toast } from "sonner";
import {
  FormField,
  FormItem,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { INDIAN_STATES, getCitiesForState } from "@/lib/constants/indian-cities";
import { PROFESSIONS } from "@/lib/constants/professions";
import {
  getSpecialtiesForProfession,
  INFLUENCER_SPECIALTIES,
} from "@/lib/constants/profession-fields";
import { TagInput } from "@/components/ui/tag-input";
import { CropImageModal } from "@/components/ui/crop-image-modal";
import { Upload, X, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { createCropImageSource } from "@/lib/crop-image-source";

function FieldLabel({
  children,
  required,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="text-sm font-medium text-foreground/80">
      {children}
      {required && <span className="ml-0.5 text-destructive">*</span>}
    </label>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 pt-2 first:pt-0">
      <div className="h-px flex-1 bg-border" />
      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {children}
      </span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}

function DateBlock({
  label,
  value,
  required,
  onChange,
  placeholder = "Select",
  hint,
  error,
}: {
  label: string;
  value: string;
  required?: boolean;
  onChange: (val: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const display = value
    ? new Date(value + "T00:00:00").toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : placeholder;

  return (
    <div
      aria-invalid={!!error}
      data-error={!!error}
      className={cn(
        "relative flex cursor-pointer flex-col gap-0.5 rounded-xl border bg-bg-surface-inset px-4 py-3 transition-all hover:border-accent-teal/40 hover:shadow-sm",
        error
          ? "border-destructive/60 ring-2 ring-destructive/10"
          : "border-border",
      )}
      onClick={() => {
        const input = inputRef.current as HTMLInputElement;
        if (input?.showPicker) {
          input.showPicker();
        } else {
          input?.focus();
        }
      }}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </div>
      <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Calendar
          className="size-3.5 shrink-0 text-muted-foreground/60"
          strokeWidth={1.5}
        />
        <span className={value ? "text-foreground" : "text-muted-foreground/60"}>
          {display}
          {hint && !value && (
            <span className="text-muted-foreground/40"> &middot; {hint}</span>
          )}
        </span>
      </div>
      <input
        ref={inputRef}
        type="date"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full pointer-events-none"
      />
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

interface BasicInfoStepProps {
  mediaFile?: File | null;
  onMediaChange?: (file: File | null) => void;
  existingCoverUrl?: string | null;
}

export function BasicInfoStep({
  mediaFile,
  onMediaChange,
  existingCoverUrl,
}: BasicInfoStepProps) {
  const {
    watch,
    setValue,
    formState: { errors },
  } = useFormContext();
  const selectedRole = watch("role_type");
  const selectedState = watch("location.state");
  const [dragOver, setDragOver] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mediaPreview, setMediaPreview] = useState<{
    file: File;
    src: string;
  } | null>(null);

  const cityOptions = selectedState ? getCitiesForState(selectedState) : [];

  useEffect(() => {
    if (!mediaFile) return;

    const url = URL.createObjectURL(mediaFile);
    const frame = requestAnimationFrame(() =>
      setMediaPreview({ file: mediaFile, src: url }),
    );
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
    };
  }, [mediaFile]);

  const openCropModal = async (file: File) => {
    try {
      const url = await createCropImageSource(file);
      setCropImageSrc(url);
      setCropModalOpen(true);
    } catch {
      toast.error("Could not read the selected image. Please try selecting it again.");
    }
  };

  const handleCropped = useCallback(
    (file: File) => {
      onMediaChange?.(file);
      setCropModalOpen(false);
      if (cropImageSrc) {
        URL.revokeObjectURL(cropImageSrc);
        setCropImageSrc(null);
      }
    },
    [onMediaChange, cropImageSrc, setCropModalOpen, setCropImageSrc],
  );

  const handleCropModalChange = useCallback(
    (open: boolean) => {
      setCropModalOpen(open);
      if (!open && cropImageSrc) {
        URL.revokeObjectURL(cropImageSrc);
        setCropImageSrc(null);
      }
    },
    [cropImageSrc, setCropModalOpen, setCropImageSrc],
  );

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      openCropModal(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <FormField
        name="name"
        render={({ field }) => (
          <FormItem className="flex flex-col gap-1.5">
            <FieldLabel required>Campaign name</FieldLabel>
            <FormControl>
              <Input
                placeholder="e.g., Summer commercial casting"
                {...field}
                className="h-11 rounded-xl border-border bg-bg-surface-inset text-sm placeholder:text-muted-foreground/60 focus-visible:ring-accent-teal/30"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        name="description"
        render={({ field }) => (
          <FormItem className="flex flex-col gap-1.5">
            <FieldLabel required>Description</FieldLabel>
            <FormControl>
              <Textarea
                placeholder="Describe the project, role, and what you're looking for..."
                className="min-h-[80px] resize-y rounded-xl border-border bg-bg-surface-inset text-sm placeholder:text-muted-foreground/60 focus-visible:ring-accent-teal/30"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-2 gap-3">
        <FormField
          name="role_type"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FieldLabel required>Role type</FieldLabel>
              <Select value={field.value ?? ""} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="h-11 rounded-xl border-border bg-bg-surface-inset text-sm">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="rounded-xl border-border bg-card">
                  {PROFESSIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {getSpecialtiesForProfession(selectedRole).length > 0 && (
        <div className="flex flex-col gap-3">
          <SectionLabel>Specialty</SectionLabel>
          <FormField
            name="specialties"
            render={({ field }) => (
              <FormItem>
                <Select
                  value={field.value?.[0] ?? ""}
                  onValueChange={(v) => field.onChange([v])}
                >
                  <FormControl>
                    <SelectTrigger className="h-11 rounded-xl border-border bg-bg-surface-inset text-sm">
                      <SelectValue placeholder="Select specialty" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="rounded-xl border-border bg-card">
                    {getSpecialtiesForProfession(selectedRole).map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}

      <div className="flex flex-col gap-3">
        <SectionLabel>Influencer</SectionLabel>
        <FormField
          name="needs_influencer"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2 flex-row-reverse justify-end">
              <FormControl>
                <input
                  type="checkbox"
                  checked={field.value ?? false}
                  onChange={(e) => field.onChange(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-accent-teal focus:ring-accent-teal/30"
                />
              </FormControl>
              <FieldLabel>Looking for an influencer?</FieldLabel>
              <FormMessage />
            </FormItem>
          )}
        />
        {watch("needs_influencer") && (
          <FormField
            name="influencer_speciality"
            render={({ field }) => (
              <FormItem>
                <TagInput
                  value={field.value ?? []}
                  onChange={field.onChange}
                  suggestions={INFLUENCER_SPECIALTIES}
                  placeholder="Select influencer specialty..."
                  maxTags={4}
                />
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>

      <SectionLabel>Location</SectionLabel>

      <div className="grid grid-cols-2 gap-3">
        <FormField
          name="location.state"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FieldLabel required>State</FieldLabel>
              <Select
                value={field.value ?? ""}
                onValueChange={(v) => {
                  field.onChange(v);
                  if (
                    cityOptions.length > 0 &&
                    !getCitiesForState(v).includes(
                      watch("location.city") || "",
                    )
                  ) {
                    setValue("location.city", "", { shouldValidate: true });
                  }
                }}
              >
                <FormControl>
                    <SelectTrigger className="h-11 rounded-xl border-border bg-bg-surface-inset text-sm">
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                </FormControl>
                  <SelectContent className="rounded-xl border-border bg-card">
                  {INDIAN_STATES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          name="location.city"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FieldLabel required>City</FieldLabel>
              <Select
                value={field.value ?? ""}
                onValueChange={field.onChange}
                disabled={!selectedState}
              >
                <FormControl>
                    <SelectTrigger className="h-11 rounded-xl border-border bg-bg-surface-inset text-sm">
                    <SelectValue
                      placeholder={selectedState ? "Select city" : "State first"}
                    />
                  </SelectTrigger>
                </FormControl>
                  <SelectContent className="rounded-xl border-border bg-card">
                  {cityOptions.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <SectionLabel>Timeline</SectionLabel>

      <FormField
        name="dates.start"
        render={({ field }) => (
          <FormItem className="hidden">
            <input type="date" {...field} />
          </FormItem>
        )}
      />
      <FormField
        name="dates.end"
        render={({ field }) => (
          <FormItem className="hidden">
            <input type="date" {...field} />
          </FormItem>
        )}
      />
      <FormField
        name="deadline"
        render={({ field }) => (
          <FormItem className="hidden">
            <input type="date" {...field} />
          </FormItem>
        )}
      />

      <div className="space-y-3">
        <DateBlock
          label="Start date"
          value={watch("dates.start") || ""}
          error={(() => {
            const d = errors.dates as unknown as Record<string, { message?: string }>;
            return d?.start?.message;
          })()}
          onChange={(val) => {
            setValue("dates.start", val, { shouldValidate: true });
            if (val && !watch("deadline")) {
              const start = new Date(val + "T00:00:00");
              const deadline = new Date(start);
              deadline.setDate(deadline.getDate() - 3);
              setValue(
                "deadline",
                deadline.toISOString().slice(0, 10),
                { shouldValidate: true },
              );
            }
          }}
        />
        <DateBlock
          label="End date"
          value={watch("dates.end") || ""}
          error={(() => {
            const d = errors.dates as unknown as Record<string, { message?: string }>;
            return d?.end?.message;
          })()}
          onChange={(val) =>
            setValue("dates.end", val, { shouldValidate: true })
          }
        />
        <DateBlock
          label="Application deadline"
          value={watch("deadline") || ""}
          required
          error={(errors.deadline?.message as string) ?? undefined}
          onChange={(val) =>
            setValue("deadline", val, { shouldValidate: true })
          }
          hint="auto-fills 3 days before start"
        />
      </div>

      <SectionLabel>Media</SectionLabel>

      <div className="space-y-3">
        {existingCoverUrl && !mediaFile && (
          <div className="relative aspect-square w-full max-w-[320px] overflow-hidden rounded-xl border border-border">
            <img
              src={existingCoverUrl}
              alt=""
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {mediaFile ? (
          <div className="relative aspect-square w-full max-w-[320px] overflow-hidden rounded-xl border border-border">
            <img
              src={mediaPreview?.file === mediaFile ? mediaPreview.src : ""}
              alt="Preview"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => onMediaChange?.(null)}
               className="absolute right-2 top-2 rounded-lg bg-black/50 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) openCropModal(file);
                e.target.value = "";
              }}
              className="hidden"
              id="campaign-media-upload"
            />
            <label
              htmlFor="campaign-media-upload"
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              className={cn(
                "flex flex-col items-center justify-center gap-3 w-full max-w-[320px] aspect-square rounded-xl border-2 border-dashed cursor-pointer transition-all duration-200",
                dragOver
                   ? "border-accent-teal bg-accent-teal-bg"
                   : "border-border bg-bg-surface-inset hover:border-accent-teal/40 hover:bg-card",
              )}
            >
              <div
                className={cn(
                  "rounded-full p-2.5 transition-colors",
                   dragOver ? "bg-accent-teal-bg" : "bg-muted",
                )}
              >
                <Upload
                  className={cn(
                    "w-5 h-5",
                     dragOver ? "text-accent-teal" : "text-muted-foreground",
                  )}
                  strokeWidth={1.5}
                />
              </div>
              <span
                className={cn(
                  "text-sm font-medium",
                   dragOver ? "text-accent-teal" : "text-muted-foreground",
                )}
              >
                {dragOver ? "Drop image here" : "Upload cover image"}
              </span>
               <span className="text-xs text-muted-foreground/60">
                PNG, JPG or WebP &middot; crops to 1:1
              </span>
            </label>
          </>
        )}
      </div>

      {cropImageSrc && (
        <CropImageModal
          open={cropModalOpen}
          onOpenChange={handleCropModalChange}
          imageSrc={cropImageSrc}
          onCropped={handleCropped}
          aspect={1}
          title="Crop campaign cover"
          description="Campaign covers use a 1:1 square format. Adjust your image to choose what will be visible."
          preview
        />
      )}
    </div>
  );
}
