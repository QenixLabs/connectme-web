"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Clock3, ExternalLink, Loader2, Pencil, Plus, RotateCcw, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProfileWorkflowNav } from "@/components/admin/profile-workflow-nav";
import { getApiErrorMessage } from "@/lib/api/client";
import { PROFILE_BANNER_PRESETS } from "@/lib/profile-banners";
import {
  profileExtractionApi,
  type ProfileMediaUpload,
  type ProfileQueueItem,
  type ProfileQueueSubmission,
} from "@/lib/api/profile-extraction";

const MAX_PROFILES = 25;
const MAX_PHOTOS = 20;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface QueueEntry {
  id: number;
  sourceText: string;
  photos: File[];
  profilePhotoIndex: number;
  banner: File | null;
  bannerPreset: string;
}

function createEntry(): QueueEntry {
  return {
    id: Date.now() + Math.random(),
    sourceText: "",
    photos: [],
    profilePhotoIndex: 0,
    banner: null,
    bannerPreset: "",
  };
}

function randomBannerPreset(): string {
  const index = Math.floor(Math.random() * PROFILE_BANNER_PRESETS.length);
  return PROFILE_BANNER_PRESETS[index]?.url ?? "";
}

function PhotoPreviews({
  photos,
  profilePhotoIndex,
  onSelect,
  disabled,
}: {
  photos: File[];
  profilePhotoIndex: number;
  onSelect: (index: number) => void;
  disabled: boolean;
}) {
  if (photos.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-3">
      {photos.map((photo, index) => (
        <button
          key={`${photo.name}-${photo.lastModified}-${index}`}
          type="button"
          aria-label={`Select ${photo.name} as profile photo`}
          aria-pressed={profilePhotoIndex === index}
          onClick={() => onSelect(index)}
          disabled={disabled}
          className={`space-y-1.5 rounded-lg border p-1.5 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
            profilePhotoIndex === index ? "border-primary ring-2 ring-primary/20" : ""
          }`}
        >
          <span className="relative block aspect-square overflow-hidden rounded-md bg-muted">
            <PhotoPreviewImage photo={photo} />
          </span>
          <span className="block truncate px-1 text-xs" title={photo.name}>{photo.name}</span>
          <span className="block px-1 text-[11px] font-medium text-primary">
            {profilePhotoIndex === index ? "Profile photo" : "Use as profile photo"}
          </span>
        </button>
      ))}
    </div>
  );
}

function PhotoPreviewImage({ photo }: { photo: File }) {
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPreviewUrl(reader.result);
    };
    reader.onerror = () => setPreviewError(true);
    reader.readAsDataURL(photo);
    return () => reader.abort();
  }, [photo]);

  if (previewError) return <span className="flex h-full items-center justify-center text-xs text-muted-foreground">Preview unavailable</span>;
  if (!previewUrl) return null;

  return <Image src={previewUrl} alt={photo.name} fill unoptimized className="object-cover" />;
}

function fileError(file: File | null): string | null {
  if (!file) return null;
  if (!SUPPORTED_IMAGE_TYPES.includes(file.type)) return `${file.name}: use JPEG, PNG, or WEBP images.`;
  if (file.size > MAX_IMAGE_SIZE) return `${file.name}: image size must be 5 MB or less.`;
  return null;
}

function statusStyle(status: ProfileQueueItem["status"]) {
  if (status === "completed") return "text-emerald-700 bg-emerald-50";
  if (status === "failed") return "text-destructive bg-destructive/10";
  if (status === "needs_review") return "text-amber-800 bg-amber-50";
  if (status === "processing") return "text-blue-700 bg-blue-50";
  return "text-muted-foreground bg-muted";
}

export default function ProfileQueuePage() {
  const [entries, setEntries] = useState<QueueEntry[]>([createEntry()]);
  const [queue, setQueue] = useState<ProfileQueueItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [busy, setBusy] = useState(false);
  const [retryingId, setRetryingId] = useState("");
  const [reviewEmails, setReviewEmails] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    try {
      setQueue(await profileExtractionApi.getQueue());
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Could not load the profile queue."));
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadQueue(), 0);
    return () => window.clearTimeout(timer);
  }, [loadQueue]);

  const hasActiveItems = queue.some((item) => item.status === "queued" || item.status === "processing");
  useEffect(() => {
    if (!hasActiveItems) return;
    const interval = window.setInterval(() => void loadQueue(), 10000);
    return () => window.clearInterval(interval);
  }, [hasActiveItems, loadQueue]);

  const updateEntry = (id: number, update: Partial<QueueEntry>) => {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...update } : entry));
  };

  const addEntries = () => {
    setEntries((current) => {
      if (current.length >= MAX_PROFILES) return current;
      return [...current, createEntry()];
    });
  };

  const submitQueue = async () => {
    setError("");
    if (entries.length === 0 || entries.length > MAX_PROFILES) {
      setError(`Add between 1 and ${MAX_PROFILES} profiles to this batch.`);
      return;
    }
    for (const [index, entry] of entries.entries()) {
      if (!entry.sourceText.trim()) {
        setError(`Profile ${index + 1}: add profile text for extraction.`);
        return;
      }
      if (entry.sourceText.trim().length > 20000) {
        setError(`Profile ${index + 1}: text must be 20,000 characters or fewer.`);
        return;
      }
      if (entry.photos.length > MAX_PHOTOS) {
        setError(`Profile ${index + 1}: add no more than ${MAX_PHOTOS} photos.`);
        return;
      }
      const photoError = entry.photos.map(fileError).find(Boolean) ?? null;
      const bannerError = fileError(entry.banner);
      if (photoError || bannerError) {
        setError(photoError || bannerError || "Unsupported image.");
        return;
      }
    }

    setBusy(true);
    try {
      const submitted: ProfileQueueSubmission[] = [];
      for (const entry of entries) {
        const photos: ProfileMediaUpload[] = [];
        for (const file of entry.photos) photos.push(await profileExtractionApi.uploadMedia(file));
        const selectedPhotoIndex =
          entry.profilePhotoIndex >= 0 && entry.profilePhotoIndex < photos.length
            ? entry.profilePhotoIndex
            : 0;
        const profilePhoto = photos[selectedPhotoIndex];
        let bannerFile = entry.banner;
        const bannerPreset = entry.bannerPreset || (bannerFile ? "" : randomBannerPreset());
        if (!bannerFile && bannerPreset) {
          const response = await fetch(bannerPreset);
          if (!response.ok) throw new Error("Could not load the selected banner preset.");
          const blob = await response.blob();
          bannerFile = new File(
            [blob],
            bannerPreset.split("/").pop() || "profile-banner.webp",
            { type: blob.type },
          );
        }
        const banner = bannerFile
          ? await profileExtractionApi.uploadMedia(bannerFile)
          : null;
        submitted.push({
          source_text: entry.sourceText.trim(),
          ...(profilePhoto ? { profile_photo_path: profilePhoto.path } : {}),
          ...(photos.length > 1
            ? {
                portfolio_photo_paths: photos
                  .filter((_, photoIndex) => photoIndex !== selectedPhotoIndex)
                  .map((photo) => photo.path),
              }
            : {}),
          ...(banner ? { banner_path: banner.path } : {}),
        });
      }
      await profileExtractionApi.addToQueue(submitted);
      setEntries([createEntry()]);
      toast.success(`${submitted.length} profile${submitted.length === 1 ? "" : "s"} added to the queue.`);
      await loadQueue();
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, "Could not add profiles to the queue."));
    } finally {
      setBusy(false);
    }
  };

  const retryItem = async (item: ProfileQueueItem) => {
    setRetryingId(item._id);
    try {
      await profileExtractionApi.retryQueueItem(item._id);
      toast.success("Queue item scheduled to retry.");
      await loadQueue();
    } catch (retryError) {
      toast.error(getApiErrorMessage(retryError, "Could not retry this queue item."));
    } finally {
      setRetryingId("");
    }
  };

  const reviewItem = async (item: ProfileQueueItem) => {
    const recipientEmail = (reviewEmails[item._id] ?? item.recipient_email ?? "").trim();
    if (!recipientEmail) {
      toast.error("Enter the recipient email before continuing.");
      return;
    }
    setRetryingId(item._id);
    try {
      await profileExtractionApi.reviewQueueItem(item._id, recipientEmail);
      toast.success("Email saved. The queue item will be processed again.");
      await loadQueue();
    } catch (reviewError) {
      toast.error(getApiErrorMessage(reviewError, "Could not update this queue item."));
    } finally {
      setRetryingId("");
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Profile queue</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Add up to {MAX_PROFILES} profiles per batch. Recipient emails are extracted from the source text; items without one clear, valid address are held for your review. Extraction, private draft creation, and claim emails run in the background.
          </p>
        </div>
        <ProfileWorkflowNav activeStep={2} />
      </header>

      <section className="space-y-5 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">New batch</h2>
            <p className="text-sm text-muted-foreground">
              Include accurate source text with the recipient’s email address.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={addEntries}
            disabled={busy || entries.length >= MAX_PROFILES}
          >
            <Plus className="mr-2 size-4" />
            Add profile
          </Button>
        </div>

        <div className="space-y-4">
          {entries.map((entry, index) => (
            <article key={entry.id} className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium">Profile {index + 1}</h3>
                {entries.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove profile ${index + 1}`}
                    onClick={() => setEntries((current) => current.filter((item) => item.id !== entry.id))}
                    disabled={busy}
                  >
                    <XCircle className="size-4" />
                  </Button>
                )}
              </div>

              <div className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 text-sm">
                    <label className="block space-y-1.5">
                      <span className="font-medium">Photos (up to {MAX_PHOTOS})</span>
                      <Input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) =>
                          updateEntry(entry.id, {
                            photos: Array.from(event.target.files ?? []),
                            profilePhotoIndex: 0,
                          })
                        }
                        disabled={busy}
                      />
                    </label>
                    {entry.photos.length > 0 && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {entry.photos.length} selected · choose which image to use as the profile photo
                      </span>
                    )}
                    <PhotoPreviews
                      photos={entry.photos}
                      profilePhotoIndex={entry.profilePhotoIndex}
                      onSelect={(profilePhotoIndex) => updateEntry(entry.id, { profilePhotoIndex })}
                      disabled={busy}
                    />
                  </div>
                  <div className="space-y-1.5 text-sm">
                    <span className="font-medium">Banner</span>
                    <p className="text-xs text-muted-foreground">Choose a preset or upload an image.</p>
                    <div className="grid grid-cols-2 gap-2">
                      {PROFILE_BANNER_PRESETS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          aria-pressed={entry.bannerPreset === preset.url}
                          onClick={() => updateEntry(entry.id, { bannerPreset: preset.url, banner: null })}
                          disabled={busy}
                          className={`relative h-16 overflow-hidden rounded-md border text-left disabled:cursor-not-allowed disabled:opacity-50 ${entry.bannerPreset === preset.url ? "border-primary ring-2 ring-primary/20" : ""}`}
                        >
                          <Image src={preset.url} alt="" fill unoptimized className="object-cover" />
                          <span className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-[10px] font-medium text-white">{preset.label}</span>
                        </button>
                      ))}
                    </div>
                    <Input
                      key={entry.bannerPreset || entry.banner?.name || "empty"}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => updateEntry(entry.id, { banner: event.target.files?.[0] ?? null, bannerPreset: "" })}
                      disabled={busy}
                    />
                    {entry.banner && <span className="block truncate text-xs text-muted-foreground">{entry.banner.name}</span>}
                    {(entry.banner || entry.bannerPreset) && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => updateEntry(entry.id, { banner: null, bannerPreset: "" })} disabled={busy}>
                        Clear banner
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Profile source text</span>
                <textarea
                  value={entry.sourceText}
                  onChange={(event) => updateEntry(entry.id, { sourceText: event.target.value })}
                  placeholder="Paste the source information for this profile..."
                  maxLength={20000}
                  rows={6}
                  disabled={busy}
                  className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                />
                <span className="text-xs text-muted-foreground">{entry.sourceText.length.toLocaleString()} / 20,000 characters</span>
              </label>
            </article>
          ))}
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Images must be JPEG, PNG, or WEBP and 5 MB or smaller.</p>
          <Button type="button" onClick={submitQueue} disabled={busy}>
            {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Upload className="mr-2 size-4" />}
            {busy ? "Uploading and queueing..." : "Add to queue"}
          </Button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Recent queue items</h2>
            <p className="text-sm text-muted-foreground">The latest 100 items are shown here.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden flex-wrap gap-1.5 sm:flex" aria-label="Queue status counts">
              {(["queued", "processing", "needs_review", "completed", "failed"] as const).map((status) => (
                <span key={status} className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyle(status)}`}>
                  {status.replace("_", " ")} {queue.filter((item) => item.status === status).length}
                </span>
              ))}
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => void loadQueue()} disabled={loadingQueue}>
              {loadingQueue ? <Loader2 className="size-4 animate-spin" /> : "Refresh"}
            </Button>
          </div>
        </div>

        {loadingQueue && queue.length === 0 ? (
          <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 size-5 animate-spin" />
            Loading queue...
          </div>
        ) : queue.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No profiles have been queued yet.
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <ul className="divide-y">
              {queue.map((item) => (
                <li key={item._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-medium">{item.recipient_email || "Recipient email not resolved"}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.created_at ? new Date(item.created_at).toLocaleString() : "Recently queued"}
                      {item.attempt_count > 0 ? ` · attempt ${item.attempt_count}` : ""}
                    </p>
                    {item.last_error && <p className="max-w-2xl text-sm text-destructive">{item.last_error}</p>}
                    {item.status === "needs_review" && (
                      <div className="mt-3 max-w-2xl space-y-3 rounded-md border border-amber-200 bg-amber-50/50 p-3">
                        <details>
                          <summary className="cursor-pointer text-sm font-medium">Review source text</summary>
                          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
                            {item.source_text || "Source text is unavailable for this item."}
                          </pre>
                        </details>
                        {item.profile_draft_id && (
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm text-muted-foreground">
                              Complete required profile fields in the saved draft before retrying.
                            </p>
                            <Button asChild type="button" size="sm" variant="outline">
                              <Link
                                href={`/admin/profile-extraction?id=${encodeURIComponent(item.profile_draft_id)}`}
                              >
                                Edit profile <Pencil className="ml-1.5 size-3.5" />
                              </Link>
                            </Button>
                          </div>
                        )}
                        {!item.profile_draft_id && (
                          <Button asChild type="button" size="sm" variant="outline">
                            <Link
                              href={`/admin/profile-extraction?queueItemId=${encodeURIComponent(item._id)}`}
                            >
                              Edit profile <Pencil className="ml-1.5 size-3.5" />
                            </Link>
                          </Button>
                        )}
                        <label className="block space-y-1.5 text-sm">
                          <span className="font-medium">
                            Recipient email{item.recipient_email ? "" : " (needed to resume)"}
                          </span>
                          <Input
                            type="email"
                            value={reviewEmails[item._id] ?? item.recipient_email ?? ""}
                            onChange={(event) => setReviewEmails((current) => ({ ...current, [item._id]: event.target.value }))}
                            placeholder="talent@example.com"
                            disabled={retryingId === item._id}
                          />
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void reviewItem(item)}
                          disabled={retryingId === item._id}
                        >
                          {retryingId === item._id ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                          {item.recipient_email ? "Retry with saved email" : "Save email and retry"}
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {item.status === "failed" && (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={
                            item.profile_draft_id
                              ? `/admin/profile-extraction?id=${encodeURIComponent(item.profile_draft_id)}`
                              : `/admin/profile-extraction?queueItemId=${encodeURIComponent(item._id)}`
                          }
                        >
                          <Pencil className="mr-1.5 size-3.5" />
                          Edit profile
                        </Link>
                      </Button>
                    )}
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyle(item.status)}`}>
                      {item.status === "completed" && <CheckCircle2 className="size-3.5" />}
                      {item.status === "processing" && <Loader2 className="size-3.5 animate-spin" />}
                      {item.status === "queued" && <Clock3 className="size-3.5" />}
                      {item.status === "failed" && <XCircle className="size-3.5" />}
                      {item.status.replace("_", " ")}
                    </span>
                    {item.status === "failed" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void retryItem(item)}
                        disabled={retryingId === item._id}
                      >
                        {retryingId === item._id ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="mr-1.5 size-3.5" />}
                        Retry
                      </Button>
                    )}
                    {item.status === "completed" && (
                      <Button asChild size="sm" variant="ghost">
                        <Link href="/admin/profile-invitations">
                          Invitations <ExternalLink className="ml-1.5 size-3.5" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
