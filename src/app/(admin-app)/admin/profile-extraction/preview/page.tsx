"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TalentProfileView } from "@/components/talent-profile/TalentProfileView";
import {
  PROFILE_EXTRACTION_PREVIEW_STORAGE_PREFIX,
  type ProfileExtractionPreviewData,
} from "@/lib/profile-extraction-preview";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPreviewData(value: unknown): value is ProfileExtractionPreviewData {
  return (
    isRecord(value) &&
    isRecord(value.profile) &&
    typeof value.profile.username === "string" &&
    Array.isArray(value.portfolioItems) &&
    value.portfolioItems.every(isRecord) &&
    Array.isArray(value.credits) &&
    value.credits.every(isRecord) &&
    Array.isArray(value.awards) &&
    value.awards.every(isRecord)
  );
}

const INVALID_PREVIEW = "__invalid_preview__";
const MISSING_PREVIEW = "__missing_preview__";
const PREVIEW_STORAGE_ERROR = "__preview_storage_error__";

function subscribeToPreview(): () => void {
  return () => {};
}

function getPreviewSnapshot(): string {
  const previewId = new URLSearchParams(window.location.search).get("id");
  if (!previewId || !/^[\da-f-]{36}$/i.test(previewId)) {
    return INVALID_PREVIEW;
  }
  try {
    return (
      window.sessionStorage.getItem(
        `${PROFILE_EXTRACTION_PREVIEW_STORAGE_PREFIX}${previewId}`,
      ) ?? MISSING_PREVIEW
    );
  } catch {
    return PREVIEW_STORAGE_ERROR;
  }
}

export default function ProfileExtractionPreviewPage() {
  const storedPreview = useSyncExternalStore(
    subscribeToPreview,
    getPreviewSnapshot,
    () => "",
  );
  let previewData: ProfileExtractionPreviewData | null = null;
  let error = "Loading profile preview…";

  if (storedPreview === INVALID_PREVIEW) {
    error = "This profile preview link is invalid or has expired.";
  } else if (storedPreview === MISSING_PREVIEW) {
    error = "This profile preview is unavailable. Reopen it from the editor.";
  } else if (storedPreview === PREVIEW_STORAGE_ERROR) {
    error = "Could not load this profile preview. Reopen it from the editor.";
  } else if (storedPreview) {
    try {
      const parsed: unknown = JSON.parse(storedPreview);
      if (isPreviewData(parsed)) {
        previewData = parsed;
      } else {
        error = "This profile preview is unavailable. Reopen it from the editor.";
      }
    } catch {
      error = "Could not load this profile preview. Reopen it from the editor.";
    }
  }

  if (!previewData) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F8FC] px-4">
        <section className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto size-8 text-destructive" />
          <h1 className="mt-3 text-lg font-semibold">Preview unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error || "Loading profile preview…"}
          </p>
          <Button asChild className="mt-5">
            <Link href="/admin/profile-extraction">
              <ArrowLeft className="mr-2 size-4" />
              Back to profile extraction
            </Link>
          </Button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F8FC] pb-10">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <p className="text-sm font-medium text-muted-foreground">
          Admin profile preview
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/admin/profile-extraction">
            <ArrowLeft className="mr-2 size-4" />
            Back to editor
          </Link>
        </Button>
      </div>
      <TalentProfileView
        profile={previewData.profile}
        portfolioItems={previewData.portfolioItems}
        credits={previewData.credits}
        testimonials={[]}
        awards={previewData.awards}
        viewerRole="admin"
        previewMode
      />
    </main>
  );
}
