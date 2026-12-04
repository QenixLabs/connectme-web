import { apiClient, getApiErrorMessage } from "./client";

export function getProfileExtractionErrorMessage(error: unknown): string {
  const message = getApiErrorMessage(error, "");
  const details: Record<string, string> = {
    "profile.professions must be an array of supported profession labels":
      "The AI returned a profession in an unsupported format or used a profession that isn't in the supported list.",
    "profile.specialties must be an array of supported specialty labels":
      "The AI returned a specialty in an unsupported format or used a specialty that isn't in the supported list.",
    "profile.preferred_cities must be an array of strings":
      "The AI returned preferred cities in an unexpected format.",
    "profile.accents must be an array of strings":
      "The AI returned accents in an unexpected format.",
    "Profile collections must contain strings":
      "The AI returned professions, specialties, preferred cities, or accents in an unexpected format.",
    "Groq returned invalid JSON":
      "The AI returned a response that could not be read. Try extracting again.",
    "Groq returned an empty profile":
      "The AI did not return any profile details. Check the source text and try again.",
    "Groq response exceeded its completion limit":
      "The source contains more detail than the AI could process in one response. Try shortening it.",
    "Unable to extract a profile right now":
      "The extraction service is temporarily unavailable. Try again shortly.",
  };
  const detail = details[message];

  if (detail) {
    return `${detail} Check that the source text clearly supports the profile details, then try again. Your existing edits and uploaded media were preserved.`;
  }
  if (message) {
    return `Profile extraction couldn't complete: ${message}. Your existing edits and uploaded media were preserved.`;
  }
  return "Profile extraction failed. Check the source text and try again. Your existing edits and uploaded media were preserved.";
}

export interface ExtractedProfile {
  contact_details: { email: string | null; phone: string | null };
  profile: Record<string, unknown>;
  experience_entries: Record<string, unknown>[];
  portfolio_entries: Record<string, unknown>[];
  inferred_fields: { field: string; value: string; source_basis: string }[];
  unmapped_data: {
    items: { field: string; value: string; reason: string }[];
  };
  suggestions: {
    username: string | null;
    headline: string | null;
    about: string | null;
    professions: string[];
  };
}

export interface ProfileDraft extends ExtractedProfile {
  _id: string;
  recipient_email: string | null;
  status: "draft" | "claiming" | "claim_pending" | "claimed" | "revoked";
  claim_expires_at: string | null;
  claimed_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProfileMediaUpload {
  path: string;
  url: string;
}

export interface ProfileQueueItem {
  _id: string;
  recipient_email: string | null;
  profile_photo_path: string | null;
  portfolio_photo_paths?: string[];
  banner_path: string | null;
  status: "queued" | "processing" | "completed" | "failed" | "needs_review";
  attempt_count: number;
  profile_draft_id: string | null;
  last_error: string | null;
  source_text?: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface ProfileQueueSubmission {
  source_text: string;
  profile_photo_path?: string;
  portfolio_photo_paths?: string[];
  banner_path?: string;
}

export interface ProfileInvitationRow {
  _id: string;
  profile_id: string;
  talent_name: string;
  profession: string;
  profile_photo: string | null;
  email: string | null;
  phone: string | null;
  created_at: string | null;
  invitation_sent_at: string | null;
  invitation_channel: string;
  invitation_status: "not_sent" | "sent" | "delivered" | "opened" | "failed";
  claim_status: "unclaimed" | "claim_initiated" | "claimed" | "expired" | "revoked";
  claimed_at: string | null;
  last_activity_at: string | null;
  invitation_sent_count: number;
  invitation_link_visits: number;
  has_active_claim_link: boolean;
  created_by: string | null;
}

export interface ProfileInvitationPage {
  items: ProfileInvitationRow[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface ProfileInvitationSummary {
  total_profiles: number;
  invitations_sent: number;
  invitations_not_sent: number;
  invitations_opened: number;
  profiles_claimed: number;
  pending_claims: number;
  expired_invitations: number;
  failed_invitations: number;
  claim_conversion_rate: number;
}

export const profileExtractionApi = {
  extract: async (content: string): Promise<ExtractedProfile> =>
    (await apiClient.post("/admin/profile-extraction/extract", { content })).data,
  uploadMedia: async (file: File): Promise<ProfileMediaUpload> => {
    const formData = new FormData();
    formData.append("file", file);
    return (
      await apiClient.post("/admin/profile-extraction/media", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
    ).data;
  },
  signMedia: async (paths: string[]): Promise<ProfileMediaUpload[]> =>
    (await apiClient.post("/admin/profile-extraction/media/sign", { paths })).data,
  addToQueue: async (entries: ProfileQueueSubmission[]): Promise<ProfileQueueItem[]> =>
    (await apiClient.post("/admin/profile-queue", { entries })).data,
  getQueue: async (): Promise<ProfileQueueItem[]> =>
    (await apiClient.get("/admin/profile-queue")).data,
  retryQueueItem: async (id: string): Promise<ProfileQueueItem> =>
    (await apiClient.post(`/admin/profile-queue/${encodeURIComponent(id)}/retry`)).data,
  saveQueueDraft: async (
    id: string,
    payload: ExtractedProfile & { recipient_email?: string },
  ): Promise<ProfileDraft> =>
    (await apiClient.post(`/admin/profile-queue/${encodeURIComponent(id)}/draft`, payload)).data,
  reviewQueueItem: async (id: string, recipient_email: string): Promise<ProfileQueueItem> =>
    (await apiClient.post(`/admin/profile-queue/${encodeURIComponent(id)}/review`, { recipient_email })).data,
  createDraft: async (payload: ExtractedProfile & { recipient_email?: string }): Promise<ProfileDraft> =>
    (await apiClient.post("/admin/profile-extraction/drafts", payload)).data,
  getDrafts: async (): Promise<ProfileDraft[]> =>
    (await apiClient.get("/admin/profile-extraction/drafts")).data,
  getDraft: async (id: string): Promise<ProfileDraft> =>
    (await apiClient.get(`/admin/profile-extraction/drafts/${encodeURIComponent(id)}`)).data,
  updateDraft: async (
    id: string,
    payload: {
      contact_details?: ExtractedProfile["contact_details"];
      profile?: Record<string, unknown>;
      suggestions?: ExtractedProfile["suggestions"];
      experience_entries?: Record<string, unknown>[];
      portfolio_entries?: Record<string, unknown>[];
      inferred_fields?: ExtractedProfile["inferred_fields"];
      unmapped_data?: ExtractedProfile["unmapped_data"];
      recipient_email?: string;
    },
  ): Promise<ProfileDraft> =>
    (await apiClient.patch(`/admin/profile-extraction/drafts/${encodeURIComponent(id)}`, payload)).data,
  issueClaimLink: async (id: string, recipient_email: string): Promise<{ claim_url: string; expires_at: string }> =>
    (await apiClient.post(`/admin/profile-extraction/drafts/${encodeURIComponent(id)}/claim-link`, { recipient_email })).data,
  revokeClaimLink: async (id: string): Promise<{ revoked: boolean }> =>
    (await apiClient.post(`/admin/profile-extraction/drafts/${encodeURIComponent(id)}/revoke`)).data,
};

export const profileInvitationApi = {
  list: async (params: Record<string, string | number>): Promise<ProfileInvitationPage> =>
    (await apiClient.get("/admin/profile-invitations", { params })).data,
  summary: async (): Promise<ProfileInvitationSummary> =>
    (await apiClient.get("/admin/profile-invitations/summary")).data,
  analytics: async (from?: string, to?: string) =>
    (await apiClient.get("/admin/profile-invitations/analytics", { params: { from, to } })).data,
  activity: async (page = 1, limit = 50) =>
    (await apiClient.get("/admin/profile-invitations/activity", { params: { page, limit } })).data,
  details: async (id: string) =>
    (await apiClient.get(`/admin/profile-invitations/${encodeURIComponent(id)}`)).data,
  copyLink: async (id: string): Promise<{ claim_url: string }> =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/copy-link`)).data,
  send: async (id: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/send`)).data,
  resend: async (id: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/resend`)).data,
  regenerate: async (id: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/regenerate`)).data,
  extend: async (id: string, days: number) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/extend`, { days })).data,
  revoke: async (id: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/revoke`)).data,
  deleteUnclaimed: async (id: string) =>
    (await apiClient.delete(`/admin/profile-invitations/${encodeURIComponent(id)}`)).data,
  addNote: async (id: string, content: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/notes`, { content })).data,
  messageCopied: async (id: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/message-copied`)).data,
  whatsappShare: async (id: string) =>
    (await apiClient.post(`/admin/profile-invitations/${encodeURIComponent(id)}/whatsapp-share`)).data,
  export: async (ids: string[]): Promise<ProfileInvitationRow[]> =>
    (await apiClient.post("/admin/profile-invitations/export", { ids })).data,
};

export type ClaimPreview = Pick<
  ExtractedProfile,
  | "profile"
  | "experience_entries"
  | "portfolio_entries"
  | "inferred_fields"
  | "unmapped_data"
  | "suggestions"
> & { verified_email?: string };

export const profileClaimApi = {
  preview: async (token: string): Promise<ClaimPreview> =>
    (await apiClient.post("/profile-claims/preview", { token })).data,
  sessionPreview: async (claim_session_token: string): Promise<ClaimPreview> =>
    (await apiClient.post("/profile-claims/session-preview", { claim_session_token })).data,
  sendOtp: async (token: string): Promise<{ message: string; recipient_hint: string }> =>
    (await apiClient.post("/profile-claims/send-otp", { token })).data,
  verifyOtp: async (token: string, otp: string): Promise<{ claim_session_token: string; expires_in: number; verified_email: string }> =>
    (await apiClient.post("/profile-claims/verify-otp", { token, otp })).data,
  complete: async (payload: {
    claim_session_token: string;
    password: string;
    username: string;
    full_legal_name: string;
    phone: string;
    location_city: string;
    profession?: string;
    accepted_terms: boolean;
  }): Promise<{ user_id: string; username: string }> =>
    (await apiClient.post("/profile-claims/complete", payload)).data,
};
