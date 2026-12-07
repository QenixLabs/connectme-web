"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TalentProfileView } from "@/components/talent-profile/TalentProfileView";
import { ProfileWorkflowNav } from "@/components/admin/profile-workflow-nav";
import {
  getApiErrorMessage,
} from "@/lib/api/client";
import { authApi } from "@/lib/api/auth";
import type {
  Award,
  Credit,
  PortfolioApiResponse,
  SectionVisibility,
  TalentProfile,
  TalentSkill,
} from "@/lib/api/talent";
import {
  profileExtractionApi,
  getProfileExtractionErrorMessage,
  type ExtractedProfile,
  type ProfileDraft,
} from "@/lib/api/profile-extraction";
import {
  PROFILE_EXTRACTION_PREVIEW_STORAGE_PREFIX,
  type ProfileExtractionPreviewData,
} from "@/lib/profile-extraction-preview";
import { mapExtractedSocialLinks } from "@/lib/profile-extraction-social-links";
import { PROFILE_BANNER_PRESETS } from "@/lib/profile-banners";

interface ProfileMedia {
  id: string;
  path: string;
  url: string;
  name: string;
}

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_MEDIA_ITEMS = 20;

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord);
}

function isInferredFields(value: unknown): value is ExtractedProfile["inferred_fields"] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.field === "string" &&
        typeof item.value === "string" &&
        typeof item.source_basis === "string",
    )
  );
}

function isUnmappedData(value: unknown): value is ExtractedProfile["unmapped_data"] {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(
      (item) =>
        isRecord(item) &&
        typeof item.field === "string" &&
        typeof item.value === "string" &&
        typeof item.reason === "string",
    )
  );
}

function isSuggestions(value: unknown): value is ExtractedProfile["suggestions"] {
  return (
    isRecord(value) &&
    (value.username === null ||
      (typeof value.username === "string" && /^[a-z0-9]{6,20}$/.test(value.username))) &&
    (value.headline === null || typeof value.headline === "string") &&
    (value.about === null || typeof value.about === "string") &&
    Array.isArray(value.professions) &&
    value.professions.every((profession) => typeof profession === "string")
  );
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function availability(value: unknown): TalentProfile["availability"] {
  return value === "available" || value === "busy" || value === "not_available"
    ? value
    : undefined;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function profileSkills(value: unknown): TalentSkill[] {
  if (!isRecordArray(value)) return [];
  return value.flatMap((skill, index) => {
    if (typeof skill.name !== "string" || !skill.name.trim()) return [];
    const proficiency =
      skill.proficiency === "beginner" ||
      skill.proficiency === "intermediate" ||
      skill.proficiency === "advanced" ||
      skill.proficiency === "expert"
        ? skill.proficiency
        : undefined;
    return [{
      name: skill.name,
      proficiency,
      order: optionalNumber(skill.order) ?? index,
    }];
  });
}

function profileSectionVisibility(value: unknown): SectionVisibility | undefined {
  if (!isRecord(value)) return undefined;
  const keys: (keyof SectionVisibility)[] = [
    "bio",
    "skills",
    "experience",
    "portfolio",
    "availability",
    "location",
    "physical_attributes",
    "languages",
    "accents",
    "documents",
    "social_links",
  ];
  const visibility: SectionVisibility = {};
  for (const key of keys) {
    if (typeof value[key] === "boolean") visibility[key] = value[key];
  }
  return visibility;
}

function isStoredMediaPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^profile-extraction\/[a-f\d]{24}\/[a-f\d-]+\.(?:jpg|png|webp)$/i.test(value)
  );
}

export default function ProfileExtractionAdminPage() {
  const queryDraftRef = useRef("");
  const queryQueueItemRef = useRef("");
  const [source, setSource] = useState("");
  const [extraction, setExtraction] = useState<ExtractedProfile | null>(null);
  const [drafts, setDrafts] = useState<ProfileDraft[]>([]);
  const [draftId, setDraftId] = useState("");
  const [queueItemId, setQueueItemId] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const [claimUrl, setClaimUrl] = useState("");
  const [createPromptOpen, setCreatePromptOpen] = useState(false);
  const [media, setMedia] = useState<ProfileMedia[]>([]);
  const [profileImageId, setProfileImageId] = useState("");
  const [bannerSelection, setBannerSelection] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingSuggestedUsername, setCheckingSuggestedUsername] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [extractionError, setExtractionError] = useState("");
  const [extractState, setExtractState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dropActive, setDropActive] = useState(false);

  const loadDrafts = async () => {
    try {
      setDrafts(await profileExtractionApi.getDrafts());
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Could not load saved profile drafts."));
    }
  };

  useEffect(() => {
    let active = true;
    profileExtractionApi
      .getDrafts()
      .then((items) => {
        if (active) setDrafts(items);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(loadError, "Could not load saved profile drafts."));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const queryQueueItemId = new URLSearchParams(window.location.search).get("queueItemId");
    if (!queryQueueItemId || queryQueueItemRef.current === queryQueueItemId) return;
    queryQueueItemRef.current = queryQueueItemId;
    void (async () => {
    try {
      const items = await profileExtractionApi.getQueue();
      const item = items.find((queueItem) => queueItem._id === queryQueueItemId);
      if (!item || !item.source_text) {
        throw new Error("Queue item source text is unavailable.");
      }
      if (!active) return;
      setQueueItemId(item._id);
      setSource(item.source_text);
      setRecipientEmail(item.recipient_email ?? "");
      setBannerSelection(item.banner_path ?? "");

      const paths = [
        item.profile_photo_path,
        item.banner_path,
        ...(item.portfolio_photo_paths ?? []),
      ].filter((path): path is string => Boolean(path));
      if (paths.length) {
        const uniquePaths = [...new Set(paths)];
        const signed = await profileExtractionApi.signMedia(uniquePaths);
        if (!active) return;
        const signedByPath = new Map(signed.map((asset) => [asset.path, asset.url]));
        const queueMedia = uniquePaths.map((path) => ({
          id: `queue-${path}`,
          path,
          url: signedByPath.get(path) ?? "",
          name: path.split("/").pop() ?? "Profile image",
        }));
        setMedia(queueMedia);
        setProfileImageId(
          queueMedia.find((asset) => asset.path === item.profile_photo_path)?.id ?? "",
        );
      }
    } catch (loadError) {
      if (active) {
        setError(getApiErrorMessage(loadError, "Could not open this queue item for editing."));
      }
    }
    })();
    return () => {
    active = false;
    };
  }, []);

  const updateExtraction = (update: (value: ExtractedProfile) => ExtractedProfile) => {
    setExtraction((current) => (current ? update(current) : current));
    setHasManualEdits(true);
  };

  const updateProfileField = (field: string, value: unknown) => {
    updateExtraction((current) => ({
      ...current,
      profile: { ...current.profile, [field]: value },
    }));
  };

  const updateLanguages = (
    update: (languages: Record<string, unknown>[]) => Record<string, unknown>[],
  ) => {
    updateExtraction((current) => ({
      ...current,
      profile: {
        ...current.profile,
        languages: update(
          isRecordArray(current.profile.languages) ? current.profile.languages : [],
        ),
      },
    }));
  };

  const applySuggestions = async () => {
    if (!extraction) return;
    let suggestedUsernameAvailable = false;
    if (extraction.suggestions.username) {
      setCheckingSuggestedUsername(true);
      try {
        const result = await authApi.checkUsername(extraction.suggestions.username);
        suggestedUsernameAvailable = result.available;
      } catch (error) {
        toast.error(getApiErrorMessage(error, "Could not check username availability. Please try again."));
        return;
      } finally {
        setCheckingSuggestedUsername(false);
      }
    }

    updateExtraction((current) => {
      const suggestions = current.suggestions;
      const professions = [
        ...new Set([
          ...stringList(current.profile.professions),
          ...suggestions.professions.filter((profession) => profession.trim()),
        ]),
      ];
      return {
        ...current,
        profile: {
          ...current.profile,
          ...(suggestions.username && suggestedUsernameAvailable
            ? { username: suggestions.username }
            : {}),
          ...(suggestions.headline?.trim() ? { headline: suggestions.headline } : {}),
          ...(suggestions.about?.trim() ? { about: suggestions.about } : {}),
          ...(suggestions.professions.length ? { professions } : {}),
        },
      };
    });
    if (extraction.suggestions.username && !suggestedUsernameAvailable) {
      toast.error("Suggested username is taken. Please choose a different username; other suggestions were applied.");
      return;
    }
    toast.success("Applied suggestions to the profile draft.");
  };

  const showExtraction = useCallback((value: ExtractedProfile, id = "", preserveRecipient = false) => {
    setExtraction(value);
    setDraftId(id);
    if (!preserveRecipient) setRecipientEmail(value.contact_details.email ?? "");
    setDraftStatus("");
    setClaimUrl("");
    setEmailConfirmed(false);
    setError("");
    setExtractionError("");
    setHasManualEdits(false);
    setExtractState("success");
    setBannerSelection(text(value.profile.hero_background));
  }, []);

  const extractProfile = async () => {
    if (hasManualEdits && !window.confirm("Regenerate and replace the manually edited profile fields? Uploaded images will be kept.")) {
      return;
    }
    setExtractState("loading");
    setError("");
    setExtractionError("");
    setBusy(true);
    try {
      const result = await profileExtractionApi.extract(source.trim());
      showExtraction(result, "", !!extraction);
      toast.success("Profile information extracted. Review and edit before saving.");
    } catch (extractError) {
      setExtractState("error");
      setExtractionError(getProfileExtractionErrorMessage(extractError));
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = async (files: FileList | File[]) => {
    const selectedFiles = Array.from(files);
    if (selectedFiles.length === 0) return;
    if (media.length + selectedFiles.length > MAX_MEDIA_ITEMS) {
      setError(`You can add up to ${MAX_MEDIA_ITEMS} images to one profile draft.`);
      return;
    }
    setError("");
    setUploading(true);
    let firstNewId = "";
    try {
      for (const file of selectedFiles) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          setError(`${file.name}: only JPEG, PNG, and WEBP images are supported.`);
          continue;
        }
        if (file.size > MAX_IMAGE_SIZE) {
          setError(`${file.name}: image must be 5 MB or smaller.`);
          continue;
        }
        try {
          const result = await profileExtractionApi.uploadMedia(file);
          const asset = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            path: result.path,
            url: result.url,
            name: file.name,
          };
          firstNewId ||= asset.id;
          setMedia((current) => [...current, asset]);
        } catch (uploadError) {
          setError(getApiErrorMessage(uploadError, `Could not upload ${file.name}.`));
        }
      }
      if (!profileImageId && firstNewId) setProfileImageId(firstNewId);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDropActive(false);
    void uploadFiles(event.dataTransfer.files);
  };

  const moveMedia = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= media.length) return;
    setMedia((current) => {
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  };

  const removeMedia = (asset: ProfileMedia) => {
    setMedia((current) => current.filter((item) => item.id !== asset.id));
    if (profileImageId === asset.id) {
      setProfileImageId("");
      if (extraction && extraction.profile.profile_photo === asset.path) {
        updateProfileField("profile_photo", null);
      }
    }
    if (bannerSelection === asset.path) setBannerSelection("");
  };

  const selectedProfileImage = media.find((asset) => asset.id === profileImageId);
  const effectiveBanner = bannerSelection;
  const contactReviewVideos =
    extraction?.unmapped_data.items.filter(
      (item) => item.field === "portfolio_video_contact_review",
    ) ?? [];

  const draftPayload = (): ExtractedProfile => {
    if (!extraction) throw new Error("Extract profile information before saving a draft.");
    const savedBanner =
      effectiveBanner.startsWith("/") && typeof window !== "undefined"
        ? new URL(effectiveBanner, window.location.origin).toString()
        : effectiveBanner;
    const mediaPaths = new Set(media.map((asset) => asset.path));
    const extractedLinks = extraction.portfolio_entries.filter(
      (entry) =>
        typeof entry.url === "string" &&
        !mediaPaths.has(entry.url) &&
        !isStoredMediaPath(entry.url),
    );
    const uploadedPortfolio = media
      .filter((asset) => asset.id !== profileImageId)
      .map((asset) => ({
        url: asset.path,
        title: asset.name,
        description: null,
        media_type: "image",
        category: "work",
      }));
    return {
      ...extraction,
      profile: {
        ...extraction.profile,
        profile_photo: selectedProfileImage?.path ?? (
          media.some((asset) => asset.path === extraction.profile.profile_photo)
            ? null
            : extraction.profile.profile_photo
        ),
        hero_background: savedBanner || null,
      },
      portfolio_entries: [...extractedLinks, ...uploadedPortfolio],
    };
  };

  const saveDraft = async (createProfile = false, sendInvitation = false) => {
    setError("");
    setBusy(true);
    try {
      const payload = draftPayload();
      const payloadWithRecipient = {
        ...payload,
        recipient_email: recipientEmail.trim() || undefined,
      };
      const draft = draftId
        ? await profileExtractionApi.updateDraft(draftId, {
            contact_details: payload.contact_details,
            profile: payload.profile,
            suggestions: payload.suggestions,
            experience_entries: payload.experience_entries,
            portfolio_entries: payload.portfolio_entries,
            inferred_fields: payload.inferred_fields,
            unmapped_data: payload.unmapped_data,
            recipient_email: recipientEmail.trim() || undefined,
          })
        : queueItemId
          ? await profileExtractionApi.saveQueueDraft(queueItemId, payloadWithRecipient)
          : await profileExtractionApi.createDraft(payloadWithRecipient);
      setDraftId(draft._id);
      setDraftStatus(draft.status);
      setExtraction(draft);
      setHasManualEdits(false);
      await loadDrafts();
      if (sendInvitation) {
        const result = await profileExtractionApi.issueClaimLink(draft._id, recipientEmail.trim());
        setClaimUrl(result.claim_url);
        setDraftStatus("claiming");
        toast.success("Private claim invitation sent.");
      } else if (createProfile) {
        toast.success("Private profile draft created and validated. It stays inaccessible until talent claims it.");
      } else {
        toast.success("Private draft saved.");
      }
    } catch (saveError) {
      setError(
        getApiErrorMessage(
          saveError,
          saveError instanceof Error ? saveError.message : "Could not save this profile draft.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const openDraft = useCallback(async (id: string) => {
    if (
      (hasManualEdits || source.trim() || Boolean(extraction && draftId !== id) || (media.length > 0 && draftId !== id)) &&
      !window.confirm("Open this saved draft and replace the current editor contents?")
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const draft = await profileExtractionApi.getDraft(id);
      showExtraction(draft, draft._id);
      setDraftStatus(draft.status);
      setRecipientEmail(draft.recipient_email ?? draft.contact_details.email ?? "");
      const paths = [
        draft.profile.profile_photo,
        draft.profile.hero_background,
        ...draft.portfolio_entries.map((entry) => entry.url),
      ].filter(
        (path): path is string => isStoredMediaPath(path),
      );
      if (paths.length) {
        const signed = await profileExtractionApi.signMedia([...new Set(paths)]);
        const signedByPath = new Map(signed.map((asset) => [asset.path, asset.url]));
        const draftMedia = [...new Set(paths)].map((path) => ({
          id: `draft-${path}`,
          path,
          url: signedByPath.get(path) ?? "",
          name: path.split("/").pop() ?? "Profile image",
        }));
        setMedia(draftMedia);
        const photoPath = draft.profile.profile_photo;
        const photoAsset = draftMedia.find((asset) => asset.path === photoPath);
        setProfileImageId(photoAsset?.id ?? "");
      } else {
        setMedia([]);
        setProfileImageId("");
      }
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Could not open this profile draft."));
    } finally {
      setBusy(false);
    }
  }, [hasManualEdits, source, extraction, draftId, media, showExtraction]);

  useEffect(() => {
    const queryDraftId = new URLSearchParams(window.location.search).get("id");
    if (!queryDraftId || queryDraftRef.current === queryDraftId) return;
    queryDraftRef.current = queryDraftId;
    void openDraft(queryDraftId);
  }, [openDraft]);

  const revokeLink = async () => {
    if (!draftId) return;
    setBusy(true);
    try {
      await profileExtractionApi.revokeClaimLink(draftId);
      setDraftStatus("revoked");
      setClaimUrl("");
      await loadDrafts();
      toast.success("Claim link revoked.");
    } catch (revokeError) {
      setError(getApiErrorMessage(revokeError, "Could not revoke this claim link."));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(claimUrl);
      toast.success("Claim link copied. Share it only with the intended talent.");
    } catch {
      setError("Could not copy the claim link. Select and copy it manually.");
    }
  };

  const reset = () => {
    if ((extraction || source || media.length) && !window.confirm("Reset this editor? Uploaded files will no longer be attached to this draft.")) {
      return;
    }
    setSource("");
    setExtraction(null);
    setDraftId("");
    setQueueItemId("");
    setDraftStatus("");
    setRecipientEmail("");
    setEmailConfirmed(false);
    setClaimUrl("");
    setMedia([]);
    setProfileImageId("");
    setBannerSelection("");
    setHasManualEdits(false);
    setError("");
    setExtractionError("");
    setExtractState("idle");
  };

  const profile = extraction?.profile ?? {};
  const suggestions = extraction?.suggestions;
  const profileProfessions = stringList(profile.professions);
  const profileLanguages = isRecordArray(profile.languages) ? profile.languages : [];
  const hasSuggestions = Boolean(
    suggestions &&
      (suggestions.username ||
        suggestions.headline?.trim() ||
        suggestions.about?.trim() ||
        suggestions.professions.length),
  );
  const suggestionsApplied = Boolean(
    suggestions &&
      (!suggestions.username || profile.username === suggestions.username) &&
      (!suggestions.headline?.trim() || profile.headline === suggestions.headline) &&
      (!suggestions.about?.trim() || profile.about === suggestions.about) &&
      suggestions.professions.every((profession) => profileProfessions.includes(profession)),
  );
  const physical = isRecord(profile.physical_attributes)
    ? profile.physical_attributes
    : {};
  const customPhysicalFields = isRecordArray(physical.custom_fields)
    ? physical.custom_fields.reduce<Record<string, string>>((fields, field) => {
        if (typeof field.name === "string" && typeof field.value === "string") {
          fields[field.name] = field.value;
        }
        return fields;
      }, {})
    : undefined;
  const socialLinks = mapExtractedSocialLinks(profile.social_links);
  const previewProfile: TalentProfile = {
    _id: "profile-draft",
    user_id: "profile-draft",
    username: text(profile.username) || "profile-preview",
    full_legal_name: optionalText(profile.full_legal_name),
    professional_name: optionalText(profile.professional_name),
    date_of_birth: optionalText(profile.date_of_birth) ?? null,
    gender: optionalText(profile.gender),
    professions: stringList(profile.professions),
    specialties: stringList(profile.specialties),
    headline: optionalText(profile.headline),
    about: optionalText(profile.about),
    profile_photo: selectedProfileImage?.url || text(profile.profile_photo) || undefined,
    hero_background: media.find((asset) => asset.path === effectiveBanner)?.url || effectiveBanner || undefined,
    location: isRecord(profile.location)
      ? {
          city: optionalText(profile.location.city),
          state: optionalText(profile.location.state),
          country: optionalText(profile.location.country),
        }
      : undefined,
    availability: availability(profile.availability),
    willing_to_travel: optionalText(profile.willing_to_travel),
    preferred_cities: stringList(profile.preferred_cities),
    years_of_experience: optionalNumber(profile.years_of_experience),
    physical_attributes: {
      height_cm: optionalNumber(physical.height_cm),
      weight_kg: optionalNumber(physical.weight_kg),
      body_type: optionalText(physical.body_type),
      complexion: optionalText(physical.complexion),
      hair_color: optionalText(physical.hair_color),
      hair_length: optionalText(physical.hair_length),
      eye_color: optionalText(physical.eye_color),
      distinctive_features: optionalText(physical.distinctive_features),
      chest: optionalText(physical.chest),
      waist: optionalText(physical.waist),
      shoe_size: optionalText(physical.shoe_size),
      tattoos: optionalText(physical.tattoos),
      custom_fields: customPhysicalFields,
    },
    languages: isRecordArray(profile.languages)
      ? profile.languages.flatMap((language) =>
          typeof language.name === "string"
            ? [{ name: language.name, fluency: text(language.fluency) }]
            : [],
        )
      : [],
    accents: stringList(profile.accents),
    skills: profileSkills(profile.skills),
    documents: isRecord(profile.documents)
      ? {
          resume_url: optionalText(profile.documents.resume_url),
          portfolio_pdf_url: optionalText(profile.documents.portfolio_pdf_url),
          measurements_sheet_url: optionalText(profile.documents.measurements_sheet_url),
        }
      : undefined,
    social_links: socialLinks,
    privacy_mode: profile.privacy_mode === "public" ||
      profile.privacy_mode === "recruiters_only" ||
      profile.privacy_mode === "private"
        ? profile.privacy_mode
        : "private",
    section_visibility: profileSectionVisibility(profile.section_visibility),
    creator_link: optionalText(profile.creator_link),
    created_at: "",
    updated_at: "",
  };
  const experienceEntries = extraction?.experience_entries ?? [];
  const previewCredits: Credit[] = experienceEntries.flatMap((entry, order) =>
    entry.type === "credit"
      ? [{
          _id: `draft-credit-${order}`,
          user_id: "profile-draft",
          type: "credit",
          project_name: optionalText(entry.project_name),
          role_played: optionalText(entry.role_played),
          platform: optionalText(entry.platform),
          director: optionalText(entry.director),
          year: optionalNumber(entry.year),
          credit_url: optionalText(entry.credit_url),
          proof_url: optionalText(entry.proof_url),
          description: optionalText(entry.description),
          media_url: optionalText(entry.media_url),
          order,
          created_at: "",
        }]
      : [],
  );
  const previewAwards: Award[] = experienceEntries.flatMap((entry, order) =>
    entry.type === "award" && optionalText(entry.title)
      ? [{
          _id: `draft-award-${order}`,
          user_id: "profile-draft",
          type: "award",
          title: optionalText(entry.title) ?? "Award",
          awarding_body: optionalText(entry.organization) ?? "",
          year: optionalNumber(entry.year),
          description: optionalText(entry.description),
          media_url: optionalText(entry.media_url),
          proof_url: optionalText(entry.proof_url),
          credit_url: optionalText(entry.credit_url),
          order,
          created_at: "",
        }]
      : [],
  );
  const extractedPortfolio: PortfolioApiResponse[] = (extraction?.portfolio_entries ?? [])
    .flatMap((entry, index) => {
      if (typeof entry.url !== "string" || !entry.url.trim()) return [];
      const type = entry.media_type === "image" ||
        entry.media_type === "video" ||
        entry.media_type === "youtube" ||
        entry.media_type === "instagram" ||
        entry.media_type === "link" ||
        entry.media_type === "document"
          ? entry.media_type
          : "link";
      const category = entry.category === "personal" || entry.category === "intro"
        ? entry.category
        : "work";
      return [{
        id: `draft-portfolio-${index}`,
        type,
        category,
        url: media.find((asset) => asset.path === entry.url)?.url || entry.url,
        title: optionalText(entry.title),
        description: optionalText(entry.description),
      }];
    });
  const previewMedia: PortfolioApiResponse[] = media
    .filter((asset) =>
      asset.id !== profileImageId &&
      !extraction?.portfolio_entries.some((entry) => entry.url === asset.path),
    )
    .map((asset, index) => ({
      id: `draft-upload-${index}`,
      type: "image",
      category: "work",
      url: asset.url,
      title: asset.name,
    }));
  const previewPortfolio = [...extractedPortfolio, ...previewMedia];
  const openProfilePreview = () => {
    if (!extraction) return;
    const previewId = crypto.randomUUID();
    const storageKey = `${PROFILE_EXTRACTION_PREVIEW_STORAGE_PREFIX}${previewId}`;
    try {
      const previewData: ProfileExtractionPreviewData = {
        profile: previewProfile,
        portfolioItems: previewPortfolio,
        credits: previewCredits,
        awards: previewAwards,
      };
      window.sessionStorage.setItem(storageKey, JSON.stringify(previewData));
      const previewWindow = window.open(
        `/admin/profile-extraction/preview?id=${encodeURIComponent(previewId)}`,
        "_blank",
      );
      if (!previewWindow) {
        window.sessionStorage.removeItem(storageKey);
        setError("Could not open the profile preview. Allow pop-ups and try again.");
        return;
      }
      previewWindow.opener = null;
    } catch (previewError) {
      window.sessionStorage.removeItem(storageKey);
      setError(
        previewError instanceof Error
          ? `Could not open the profile preview: ${previewError.message}`
          : "Could not open the profile preview.",
      );
    }
  };
  const requiredMissing = [
    !text(profile.full_legal_name).trim() && "Full legal name",
    !text(profile.username).trim() && "Username",
    stringList(profile.professions).length === 0 && "At least one profession",
    !(isRecord(profile.location) && text(profile.location.city).trim()) && "City",
    profileLanguages.some(
      (language) => !text(language.name).trim() || !text(language.fluency).trim(),
    ) && "Language name and fluency (complete or remove incomplete entries)",
  ].filter((field): field is string => Boolean(field));
  const recipientEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim());

  return (
    <div className="space-y-6 pb-24">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Profile extraction</h1>
          <p className="mt-1 max-w-4xl text-sm text-muted-foreground">
            Extract and edit a private profile draft. Media and text are managed independently. Nothing becomes an account or public profile until the talent verifies their email, accepts the terms, and claims it.
          </p>
        </div>
        <ProfileWorkflowNav activeStep={1} />
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-xl border bg-card p-4">
          <PanelHeading title="1. Profile information" subtitle="Paste unstructured details and regenerate after review." />
          <label htmlFor="profile-source" className="mt-4 block text-sm font-medium">
            Source text
          </label>
          <textarea
            id="profile-source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            maxLength={20000}
            rows={13}
            placeholder="Paste profile information here. Avoid passwords, credentials, or unrelated sensitive content."
            className="mt-2 w-full resize-y rounded-md border bg-background p-3 text-sm"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {source.length.toLocaleString()} / 20,000 characters. Source text is not stored; credentials are redacted before provider submission.
          </p>
          <Button className="mt-3 w-full" disabled={busy || !source.trim()} onClick={() => void extractProfile()}>
            {extractState === "loading" ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
            {extraction ? "Extract with AI again" : "Extract with AI"}
          </Button>
          <div className="mt-3 min-h-10" aria-live="polite">
            {extractState === "loading" && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Extracting profile details…</p>
            )}
            {extractState === "success" && (
              <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="size-4" /> Extraction ready for review.</p>
            )}
            {extractState === "error" && (
              <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{extractionError}</span>
              </p>
            )}
          </div>
          <div className="mt-2 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            AI-generated suggestions remain separate from extracted facts. Confirm every claim before creating a private draft.
          </div>
        </section>

        <section className="min-w-0 rounded-xl border bg-card p-4">
          <PanelHeading title="2. Media management" subtitle="Upload images independently of AI extraction." />
          <div
            onDragEnter={(event) => {
              event.preventDefault();
              dragDepth.current += 1;
              setDropActive(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              event.preventDefault();
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (!dragDepth.current) setDropActive(false);
            }}
            onDrop={handleDrop}
            className={`mt-4 rounded-lg border-2 border-dashed p-5 text-center transition-colors ${dropActive ? "border-primary bg-primary/5" : "border-border"}`}
          >
            <ImagePlus className="mx-auto size-7 text-muted-foreground" />
            <p className="mt-2 text-sm font-medium">Drop images here</p>
            <p className="mt-1 text-xs text-muted-foreground">JPEG, PNG, or WEBP · max 5 MB each · up to {MAX_MEDIA_ITEMS}</p>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                if (event.target.files) void uploadFiles(event.target.files);
              }}
            />
            <Button className="mt-3" variant="outline" disabled={uploading} onClick={() => fileInput.current?.click()}>
              {uploading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Upload className="mr-2 size-4" />}
              Choose images
            </Button>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Uploaded images <span className="font-normal text-muted-foreground">({media.length})</span></h3>
            {media.length > 0 && <p className="text-xs text-muted-foreground">Select one profile photo</p>}
          </div>
          {media.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">Your images will appear here. The first uploaded image is selected as the profile photo.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((asset, index) => (
                <article key={asset.id} className={`overflow-hidden rounded-lg border ${asset.id === profileImageId ? "border-primary ring-2 ring-primary/20" : ""}`}>
                  <button
                    type="button"
                    onClick={() => setProfileImageId(asset.id)}
                    className="relative block aspect-square w-full bg-muted text-left"
                    aria-label={`Select ${asset.name} as profile photo`}
                  >
                    <Image src={asset.url} alt={asset.name} fill unoptimized className="object-cover" />
                    {asset.id === profileImageId && <span className="absolute bottom-2 left-2 rounded-full bg-primary px-2 py-1 text-[10px] font-semibold text-primary-foreground">Profile photo</span>}
                  </button>
                  <div className="flex items-center justify-between gap-1 p-2">
                    <span className="min-w-0 truncate text-[11px]" title={asset.name}>{asset.name}</span>
                    <div className="flex shrink-0 items-center">
                      <button type="button" className="rounded p-1 hover:bg-muted disabled:opacity-40" aria-label={`Move ${asset.name} up`} disabled={index === 0} onClick={() => moveMedia(index, -1)}><ChevronUp className="size-3.5" /></button>
                      <button type="button" className="rounded p-1 hover:bg-muted disabled:opacity-40" aria-label={`Move ${asset.name} down`} disabled={index === media.length - 1} onClick={() => moveMedia(index, 1)}><ChevronDown className="size-3.5" /></button>
                      <button type="button" className="rounded p-1 text-destructive hover:bg-destructive/10" aria-label={`Remove ${asset.name}`} onClick={() => removeMedia(asset)}><X className="size-3.5" /></button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">The selected photo is excluded from the portfolio. Remaining images are added as portfolio items in the order shown.</p>

          <div className="mt-5 border-t pt-4">
            <h3 className="text-sm font-semibold">Profile banner</h3>
            <p className="mt-1 text-xs text-muted-foreground">Choose a preset or use one of your uploaded images.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {PROFILE_BANNER_PRESETS.map((preset) => (
                <button key={preset.url} type="button" onClick={() => { setBannerSelection(preset.url); setHasManualEdits(true); }} className={`relative h-16 overflow-hidden rounded-md border text-left ${effectiveBanner === preset.url ? "border-primary ring-2 ring-primary/20" : ""}`}>
                  <Image src={preset.url} alt="" fill unoptimized className="object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-[10px] font-medium text-white">{preset.label}</span>
                </button>
              ))}
              {media.map((asset) => (
                <button key={`banner-${asset.id}`} type="button" onClick={() => { setBannerSelection(asset.path); setHasManualEdits(true); }} className={`relative h-16 overflow-hidden rounded-md border text-left ${effectiveBanner === asset.path ? "border-primary ring-2 ring-primary/20" : ""}`}>
                  <Image src={asset.url} alt="" fill unoptimized className="object-cover" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-2 py-1 text-[10px] font-medium text-white">{asset.name}</span>
                </button>
              ))}
            </div>
            <Button type="button" size="sm" variant="ghost" className="mt-1" onClick={() => { setBannerSelection(""); setHasManualEdits(true); }}>Clear banner</Button>
          </div>
        </section>

        <section className="min-w-0 rounded-xl border bg-card p-4 lg:col-span-2">
          <PanelHeading title="3. Live profile preview" subtitle="Preview updates as you edit profile details or media." />
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!extraction}
              onClick={openProfilePreview}
            >
              <ExternalLink className="mr-2 size-4" />
              Open profile in new tab
            </Button>
          </div>
          {requiredMissing.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-400/50 bg-amber-50/60 p-3 text-xs text-amber-900">
              <p className="flex items-center gap-2 font-semibold"><AlertCircle className="size-4" /> Missing required fields</p>
              <p className="mt-1">{requiredMissing.join(" · ")}</p>
            </div>
          )}
          {!extraction && media.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed p-8 text-center">
              <UserRound className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">Your preview will appear here</p>
              <p className="mt-1 text-xs text-muted-foreground">Extract profile details or add media to get started.</p>
            </div>
          ) : (
            <div className="mt-3 overflow-hidden rounded-xl border bg-background">
              <TalentProfileView
                profile={previewProfile}
                portfolioItems={previewPortfolio}
                credits={previewCredits}
                testimonials={[]}
                awards={previewAwards}
                viewerRole="admin"
                previewMode
              />
              <div className="px-4 pb-4">
                {contactReviewVideos.length > 0 && (
                  <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <p className="flex items-center gap-1.5 font-semibold"><AlertCircle className="size-3.5" /> Video contact details need admin review</p>
                    {contactReviewVideos.map((item, index) => (
                      <p key={`${item.value}-${index}`} className="mt-1 break-all">
                        {item.value}: {item.reason}
                      </p>
                    ))}
                  </div>
                )}
                {extraction?.suggestions && (
                  <div className="rounded-lg border border-violet-300/50 bg-violet-50/50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-900">
                        <Sparkles className="size-3.5" /> AI suggestions · {suggestionsApplied ? "applied" : "not applied"}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!hasSuggestions || suggestionsApplied || checkingSuggestedUsername}
                        onClick={applySuggestions}
                        title="Apply non-empty suggestions. Suggested professions are added without removing extracted professions."
                      >
                        {checkingSuggestedUsername
                          ? "Checking username..."
                          : suggestionsApplied
                            ? "Applied"
                            : "Apply suggestions"}
                      </Button>
                    </div>
                    {extraction.suggestions.username && <p className="mt-1 text-xs">Username idea: {extraction.suggestions.username} · availability checked when applying</p>}
                    {extraction.suggestions.headline && <p className="mt-1 text-xs">{extraction.suggestions.headline}</p>}
                    {extraction.suggestions.about && <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{extraction.suggestions.about}</p>}
                    {extraction.suggestions.professions.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{extraction.suggestions.professions.join(" · ")}</p>}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-4 space-y-3">
            <h3 className="text-sm font-semibold">Edit profile details</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full legal name" value={text(profile.full_legal_name)} onChange={(value) => updateProfileField("full_legal_name", value || null)} missing={!text(profile.full_legal_name).trim()} />
              <Field label="Username" value={text(profile.username)} onChange={(value) => updateProfileField("username", value || null)} missing={!text(profile.username).trim()} />
              <Field label="Professional name" value={text(profile.professional_name)} onChange={(value) => updateProfileField("professional_name", value || null)} />
              <Field label="Headline" value={text(profile.headline)} onChange={(value) => updateProfileField("headline", value || null)} />
              <Field label="Professions (comma separated)" value={stringList(profile.professions).join(", ")} onChange={(value) => updateProfileField("professions", value.split(",").map((item) => item.trim()).filter(Boolean))} missing={stringList(profile.professions).length === 0} />
              <Field label="City" value={text(isRecord(profile.location) ? profile.location.city : "")} onChange={(value) => updateProfileField("location", { ...(isRecord(profile.location) ? profile.location : {}), city: value || null })} missing={!text(isRecord(profile.location) ? profile.location.city : "").trim()} />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium">Languages</p>
              {profileLanguages.map((language, index) => (
                <div key={`language-${index}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <Field
                    label={`Language ${index + 1}`}
                    value={text(language.name)}
                    onChange={(value) =>
                      updateLanguages((items) =>
                        items.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, name: value } : item,
                        ),
                      )
                    }
                    missing={!text(language.name).trim()}
                  />
                  <Field
                    label="Fluency"
                    value={text(language.fluency)}
                    onChange={(value) =>
                      updateLanguages((items) =>
                        items.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, fluency: value } : item,
                        ),
                      )
                    }
                    missing={!text(language.fluency).trim()}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="self-end"
                    aria-label={`Remove language ${index + 1}`}
                    onClick={() =>
                      updateLanguages((items) => items.filter((_, itemIndex) => itemIndex !== index))
                    }
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  updateLanguages((items) => [...items, { name: "", fluency: null }])
                }
              >
                Add language
              </Button>
            </div>
            <label className="block text-xs font-medium">
              About
              <textarea value={text(profile.about)} onChange={(event) => updateProfileField("about", event.target.value || null)} rows={4} className="mt-1.5 w-full rounded-md border bg-background p-2.5 text-sm" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email" type="email" value={text(extraction?.contact_details.email)} onChange={(value) => updateExtraction((current) => ({ ...current, contact_details: { ...current.contact_details, email: value || null } }))} />
              <Field label="Phone" value={text(extraction?.contact_details.phone)} onChange={(value) => updateExtraction((current) => ({ ...current, contact_details: { ...current.contact_details, phone: value || null } }))} />
            </div>

            {extraction && (
              <>
                <details className="rounded-lg border p-3">
                  <summary className="cursor-pointer text-sm font-medium">All profile fields (JSON)</summary>
                  <div className="mt-3">
                    <JsonEditor<Record<string, unknown>>
                      label="Complete profile object"
                      value={pretty(extraction.profile)}
                      validate={isRecord}
                      onValue={(value) => {
                        updateExtraction((current) => ({ ...current, profile: value }));
                        setBannerSelection(text(value.hero_background));
                        const selected = media.find((asset) => asset.path === value.profile_photo);
                        setProfileImageId(selected?.id ?? "");
                      }}
                    />
                  </div>
                </details>
                <details className="rounded-lg border p-3">
                  <summary className="cursor-pointer text-sm font-medium">Experiences, portfolio media, suggestions, and extraction notes</summary>
                  <div className="mt-3 space-y-3">
                    <JsonEditor<Record<string, unknown>[]> label="Experience entries" value={pretty(extraction.experience_entries)} validate={isRecordArray} onValue={(value) => updateExtraction((current) => ({ ...current, experience_entries: value }))} />
                    <JsonEditor<Record<string, unknown>[]> label="Extracted portfolio media" value={pretty(extraction.portfolio_entries)} validate={isRecordArray} onValue={(value) => updateExtraction((current) => ({ ...current, portfolio_entries: value }))} />
                    <JsonEditor<ExtractedProfile["suggestions"]> label="AI-generated suggestions" value={pretty(extraction.suggestions)} validate={isSuggestions} onValue={(value) => updateExtraction((current) => ({ ...current, suggestions: value }))} />
                    <JsonEditor<ExtractedProfile["inferred_fields"]> label="Logically inferred fields" value={pretty(extraction.inferred_fields)} validate={isInferredFields} onValue={(value) => updateExtraction((current) => ({ ...current, inferred_fields: value }))} />
                    <JsonEditor<ExtractedProfile["unmapped_data"]> label="Unmapped source details" value={pretty(extraction.unmapped_data)} validate={isUnmappedData} onValue={(value) => updateExtraction((current) => ({ ...current, unmapped_data: value }))} />
                  </div>
                </details>
              </>
            )}
          </div>
        </section>
      </div>

      {(drafts.length > 0 || extraction) && (
        <section className="grid gap-4 rounded-xl border bg-card p-4 lg:grid-cols-2">
          <div>
            <h2 className="font-semibold">Saved private drafts</h2>
            <p className="mt-1 text-xs text-muted-foreground">Open a draft to continue editing or manage its claim invitation.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {drafts.map((draft) => (
                <Button key={draft._id} variant="outline" size="sm" disabled={busy} onClick={() => void openDraft(draft._id)}>
                  {String(draft.profile.full_legal_name || draft.profile.username || "Untitled profile")} · {draft.status}
                </Button>
              ))}
              {drafts.length === 0 && <p className="text-sm text-muted-foreground">No saved drafts yet.</p>}
            </div>
          </div>
          <div>
            <h2 className="font-semibold">Invite talent to claim</h2>
            <p className="mt-1 text-xs text-muted-foreground">Only a confirmed email recipient can claim the private draft. Existing accounts cannot be duplicated.</p>
            <p className="mt-1 text-xs text-muted-foreground">Complete all required fields before sending the claim link. You can save an incomplete draft and finish it later.</p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <Input type="email" value={recipientEmail} onChange={(event) => { setRecipientEmail(event.target.value); setEmailConfirmed(false); }} placeholder="Talent recipient email" aria-label="Talent recipient email" />
              {draftStatus && <span className="rounded-full bg-muted px-3 py-2 text-xs capitalize">{draftStatus.replaceAll("_", " ")}</span>}
            </div>
            <label className="mt-3 flex items-start gap-2 text-xs">
              <input type="checkbox" checked={emailConfirmed} onChange={(event) => setEmailConfirmed(event.target.checked)} className="mt-0.5" />
              <span>I confirmed this email and have permission to send the private profile preview.</span>
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy || !draftId || requiredMissing.length > 0 || !recipientEmailValid || !emailConfirmed}
                onClick={() => void saveDraft(false, true)}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Link2 className="mr-2 size-4" />}
                {draftStatus === "claiming" ? "Resend claim link" : "Approve and send claim link"}
              </Button>
              {draftStatus === "claiming" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void revokeLink()}>Revoke link</Button>}
            </div>
            {claimUrl && (
              <div className="mt-3 rounded-lg border bg-muted/30 p-3">
                <p className="text-xs font-medium">Private claim link</p>
                <p className="mt-1 break-all text-xs text-muted-foreground">{claimUrl}</p>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => void copyLink()}><Copy className="mr-2 size-3.5" /> Copy link</Button>
              </div>
            )}
          </div>
        </section>
      )}

      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p className="hidden text-xs text-muted-foreground sm:block">
            {draftId ? `Editing private draft · ${draftStatus || "draft"}` : "No profile is created until you approve the validated draft."}
          </p>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy || uploading} onClick={reset}><RotateCcw className="mr-2 size-4" /> Reset</Button>
            <Button variant="outline" disabled={busy || uploading || !extraction} onClick={() => void saveDraft()}><Save className="mr-2 size-4" /> Save Draft</Button>
            <Button
              disabled={busy || uploading || !extraction || requiredMissing.length > 0}
              onClick={() => setCreatePromptOpen(true)}
            >
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
              Create Profile
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={createPromptOpen} onOpenChange={setCreatePromptOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve and send claim link?</DialogTitle>
            <DialogDescription>
              Create this private profile draft. You can also approve it and send the claim link
              {recipientEmail.trim() ? ` to ${recipientEmail.trim()}` : " after entering a recipient email"}.
              The profile stays private until the recipient claims it.
            </DialogDescription>
          </DialogHeader>
          {!recipientEmailValid || !emailConfirmed ? (
            <p className="text-sm text-muted-foreground">
              To send the link now, enter a valid recipient email and confirm permission in the
              invitation section.
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setCreatePromptOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setCreatePromptOpen(false);
                void saveDraft(true);
              }}
            >
              Create draft only
            </Button>
            <Button
              disabled={busy || uploading || !recipientEmailValid || !emailConfirmed}
              onClick={() => {
                setCreatePromptOpen(false);
                void saveDraft(true, true);
              }}
            >
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Link2 className="mr-2 size-4" />}
              Approve and send claim link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PanelHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  missing = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  missing?: boolean;
}) {
  return (
    <label className="block text-xs font-medium">
      {label}
      <Input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={missing || undefined}
        className={`mt-1.5 h-9 text-sm ${missing ? "border-amber-500 focus-visible:ring-amber-500" : ""}`}
      />
    </label>
  );
}

function JsonEditor<T>({
  label,
  value,
  validate,
  onValue,
}: {
  label: string;
  value: string;
  validate: (value: unknown) => value is T;
  onValue: (value: T) => void;
}) {
  const [textValue, setTextValue] = useState(value);
  const [invalid, setInvalid] = useState(false);
  const editing = useRef(false);

  useEffect(() => {
    if (!editing.current) setTextValue(value);
  }, [value]);

  return (
    <label className="block text-xs font-medium">
      {label}
      <textarea
        value={textValue}
        onFocus={() => { editing.current = true; }}
        onBlur={() => {
          editing.current = false;
          setTextValue(value);
          setInvalid(false);
        }}
        onChange={(event) => {
          const next = event.target.value;
          setTextValue(next);
          try {
            const parsed: unknown = JSON.parse(next);
            if (!validate(parsed)) {
              setInvalid(true);
              return;
            }
            setInvalid(false);
            onValue(parsed);
          } catch {
            setInvalid(true);
          }
        }}
        rows={Math.min(16, Math.max(6, textValue.split("\n").length))}
        spellCheck={false}
        className={`mt-1.5 w-full rounded-md border bg-background p-2.5 font-mono text-xs ${invalid ? "border-destructive" : ""}`}
      />
      {invalid && <span className="mt-1 block text-xs text-destructive">Enter valid JSON with the expected object or array shape.</span>}
    </label>
  );
}
