import type {
  Award,
  Credit,
  PortfolioApiResponse,
  TalentProfile,
} from "@/lib/api/talent";

export interface ProfileExtractionPreviewData {
  profile: TalentProfile;
  portfolioItems: PortfolioApiResponse[];
  credits: Credit[];
  awards: Award[];
}

export const PROFILE_EXTRACTION_PREVIEW_STORAGE_PREFIX =
  "profile-extraction-preview:";
