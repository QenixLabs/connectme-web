import { apiClient } from "./client";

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
