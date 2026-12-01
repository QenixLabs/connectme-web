"use client";

import { PublicTalentProfileClient } from "@/components/talent-profile/PublicTalentProfileClient";
import { TalentProfileView } from "@/components/talent-profile/TalentProfileView";
import type {
  Award,
  Credit,
  PortfolioApiResponse,
  TalentProfile,
  TalentSkill,
} from "@/lib/api/talent";

type InvitationProfileData = {
  _id: string;
  profile_id: string;
  claim_status: string;
  claimed_username: string | null;
  talent_name: string;
  profession: string;
  created_at: string | null;
  profile_photo: string | null;
  profile: Record<string, unknown>;
  suggestions?: {
    username?: string | null;
    headline?: string | null;
    about?: string | null;
    professions?: string[];
  };
  experience_entries: unknown[];
  portfolio_entries: unknown[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function optionalText(value: unknown): string | undefined {
  return text(value).trim() ? text(value) : undefined;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function mapSkills(value: unknown): TalentSkill[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!isRecord(item) || !text(item.name).trim()) return [];
    const proficiency =
      item.proficiency === "beginner" ||
      item.proficiency === "intermediate" ||
      item.proficiency === "advanced" ||
      item.proficiency === "expert"
        ? item.proficiency
        : undefined;
    return [{ name: text(item.name), proficiency, order: optionalNumber(item.order) ?? index }];
  });
}

function mapSocialLinks(value: unknown): NonNullable<TalentProfile["social_links"]> {
  const entries: [string, unknown][] = Array.isArray(value)
    ? value.flatMap((item): [string, unknown][] =>
        isRecord(item) && typeof item.platform === "string"
          ? [[item.platform, item]]
          : [],
      )
    : isRecord(value)
      ? Object.entries(value)
      : [];
  return entries.reduce<NonNullable<TalentProfile["social_links"]>>(
    (result, [platform, item]) => {
      if (!isRecord(item) || typeof item.url !== "string") return result;
      result[platform] = {
        url: item.url,
        visibility: optionalText(item.visibility),
        show_on_profile:
          typeof item.show_on_profile === "boolean" ? item.show_on_profile : undefined,
      };
      return result;
    },
    {},
  );
}

function toPreviewProfile(detail: InvitationProfileData): TalentProfile {
  const source = detail.profile;
  const physical = isRecord(source.physical_attributes) ? source.physical_attributes : {};
  const location = isRecord(source.location) ? source.location : {};
  const languages = Array.isArray(source.languages) ? source.languages : [];

  return {
    _id: detail._id,
    user_id: detail._id,
    username:
      optionalText(detail.claimed_username) ??
      optionalText(source.username) ??
      optionalText(detail.suggestions?.username) ??
      `profile-${detail.profile_id}`,
    full_legal_name: optionalText(source.full_legal_name),
    professional_name: optionalText(source.professional_name),
    date_of_birth: optionalText(source.date_of_birth) ?? null,
    gender: optionalText(source.gender),
    profile_photo: optionalText(detail.profile_photo) ?? optionalText(source.profile_photo),
    hero_background: optionalText(source.hero_background),
    location: {
      city: optionalText(location.city),
      state: optionalText(location.state),
      country: optionalText(location.country),
    },
    professions:
      stringList(source.professions).length > 0
        ? stringList(source.professions)
        : detail.suggestions?.professions ?? (detail.profession ? [detail.profession] : []),
    specialties: stringList(source.specialties),
    headline: optionalText(source.headline) ?? optionalText(detail.suggestions?.headline),
    about: optionalText(source.about) ?? optionalText(detail.suggestions?.about),
    years_of_experience: optionalNumber(source.years_of_experience),
    availability:
      source.availability === "available" ||
      source.availability === "busy" ||
      source.availability === "not_available"
        ? source.availability
        : undefined,
    willing_to_travel: optionalText(source.willing_to_travel),
    preferred_cities: stringList(source.preferred_cities),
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
      custom_fields: isRecord(physical.custom_fields)
        ? Object.fromEntries(
            Object.entries(physical.custom_fields).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          )
        : undefined,
    },
    languages: languages.flatMap((item) =>
      isRecord(item) && typeof item.name === "string"
        ? [{ name: item.name, fluency: text(item.fluency) }]
        : [],
    ),
    accents: stringList(source.accents),
    skills: mapSkills(source.skills),
    documents: isRecord(source.documents)
      ? {
          resume_url: optionalText(source.documents.resume_url),
          portfolio_pdf_url: optionalText(source.documents.portfolio_pdf_url),
          measurements_sheet_url: optionalText(source.documents.measurements_sheet_url),
        }
      : undefined,
    social_links: mapSocialLinks(source.social_links),
    privacy_mode:
      source.privacy_mode === "public" ||
      source.privacy_mode === "recruiters_only" ||
      source.privacy_mode === "private"
        ? source.privacy_mode
        : "private",
    created_at: detail.created_at ?? "",
    updated_at: "",
  };
}

function toExperiencePreview(detail: InvitationProfileData) {
  const credits: Credit[] = [];
  const awards: Award[] = [];

  detail.experience_entries.forEach((value, order) => {
    if (!isRecord(value)) return;
    if (value.type === "credit") {
      credits.push({
        _id: `draft-credit-${order}`,
        user_id: detail._id,
        type: "credit",
        project_name: optionalText(value.project_name),
        role_played: optionalText(value.role_played),
        platform: optionalText(value.platform),
        director: optionalText(value.director),
        year: optionalNumber(value.year),
        credit_url: optionalText(value.credit_url),
        proof_url: optionalText(value.proof_url),
        description: optionalText(value.description),
        media_url: optionalText(value.media_url),
        order,
        created_at: "",
      });
    } else if (value.type === "award" && optionalText(value.title)) {
      awards.push({
        _id: `draft-award-${order}`,
        user_id: detail._id,
        type: "award",
        title: optionalText(value.title) ?? "Award",
        awarding_body: optionalText(value.organization) ?? "",
        year: optionalNumber(value.year),
        description: optionalText(value.description),
        media_url: optionalText(value.media_url),
        proof_url: optionalText(value.proof_url),
        credit_url: optionalText(value.credit_url),
        order,
        created_at: "",
      });
    }
  });

  const portfolioItems: PortfolioApiResponse[] = detail.portfolio_entries.flatMap(
    (value, index) => {
      if (!isRecord(value) || !text(value.url).trim()) return [];
      const type =
        value.media_type === "image" ||
        value.media_type === "video" ||
        value.media_type === "youtube" ||
        value.media_type === "instagram" ||
        value.media_type === "document"
          ? value.media_type
          : "link";
      const category =
        value.category === "personal" || value.category === "intro"
          ? value.category
          : "work";
      return [
        {
          id: `draft-portfolio-${index}`,
          type,
          category,
          url: text(value.url),
          title: optionalText(value.title),
          description: optionalText(value.description),
        },
      ];
    },
  );

  return { credits, awards, portfolioItems };
}

export function InvitationProfilePreview({ detail }: { detail: InvitationProfileData }) {
  const username =
    optionalText(detail.claimed_username) ??
    optionalText(detail.profile.username) ??
    optionalText(detail.suggestions?.username);

  if (detail.claim_status === "claimed" && username) {
    return <PublicTalentProfileClient username={username} previewMode />;
  }

  const profile = toPreviewProfile(detail);
  const { credits, awards, portfolioItems } = toExperiencePreview(detail);
  return (
    <TalentProfileView
      profile={profile}
      portfolioItems={portfolioItems}
      credits={credits}
      testimonials={[]}
      awards={awards}
      viewerRole="admin"
      previewMode
    />
  );
}
