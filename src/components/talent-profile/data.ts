import type {
  TalentProfile,
  PortfolioApiResponse,
  Credit,
  Achievement,
  Testimonial,
  Award,
} from "@/lib/api/talent";
import type { PortfolioItem } from "@/lib/types/portfolio";
import { getYouTubeThumbnail } from "@/hooks/use-portfolio";

export interface DetailField {
  label: string;
  value: string;
}

export interface DetailGroup {
  title: string;
  fields: DetailField[];
}

export interface ExperienceItem {
  id: string;
  year?: number;
  role: string;
  platform?: string;
  company: string;
  projectName?: string;
  director?: string;
  creditUrl?: string;
  mediaUrl?: string;
  description: string;
}

export interface ReviewItem {
  id: string;
  name: string;
  role: string;
  rating: number;
  when: string;
  quote: string;
}

export interface AwardItem {
  id: string;
  name: string;
  issuer: string;
  year?: number;
  description?: string;
  mediaUrl?: string;
  linkUrl?: string;
}

export function formatLocation(
  location?: { country?: string; state?: string; city?: string },
): string {
  if (!location) return "";
  return [location.city, location.state, location.country]
    .filter(Boolean)
    .join(", ");
}

export function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
  return `${Math.floor(diffDays / 365)} years ago`;
}

function formatHeight(cm: number): string {
  const feet = Math.floor(cm / 30.48);
  const inches = Math.round((cm / 25.4) % 12);
  return `${feet}'${inches}"`;
}

function computeAge(dateOfBirth: string): number | null {
  const birth = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export function getDetailGroups(
  profile: TalentProfile,
  awards: AwardItem[],
): DetailGroup[] {
  const groups: DetailGroup[] = [];

  // Personal Information
  const personalFields: DetailField[] = [];
  if (profile.date_of_birth) {
    const age = computeAge(profile.date_of_birth);
    if (age !== null) personalFields.push({ label: "Age", value: String(age) });
  }
  if (profile.gender) personalFields.push({ label: "Gender", value: profile.gender });
  if (profile.languages && profile.languages.length > 0) {
    personalFields.push({
      label: "Languages",
      value: profile.languages.map((l) => `${l.name} (${l.fluency})`).join(", "),
    });
  }
  if (profile.accents && profile.accents.length > 0) {
    personalFields.push({ label: "Accents", value: profile.accents.join(", ") });
  }
  if (profile.location) {
    const loc = formatLocation(profile.location);
    if (loc) personalFields.push({ label: "Location", value: loc });
  }
  if (personalFields.length > 0) {
    groups.push({ title: "Personal Information", fields: personalFields });
  }

  // Physical Attributes
  const physicalFields: DetailField[] = [];
  const pa = profile.physical_attributes;
  if (pa?.height_cm) physicalFields.push({ label: "Height", value: formatHeight(pa.height_cm) });
  if (pa?.weight_kg) physicalFields.push({ label: "Weight", value: `${pa.weight_kg} kg` });
  if (pa?.body_type) physicalFields.push({ label: "Body Type", value: pa.body_type });
  if (pa?.complexion) physicalFields.push({ label: "Complexion", value: pa.complexion });
  if (pa?.hair_color) physicalFields.push({ label: "Hair Color", value: pa.hair_color });
  if (pa?.hair_length) physicalFields.push({ label: "Hair Length", value: pa.hair_length });
  if (pa?.eye_color) physicalFields.push({ label: "Eye Color", value: pa.eye_color });
  if (pa?.chest) physicalFields.push({ label: "Chest", value: pa.chest });
  if (pa?.waist) physicalFields.push({ label: "Waist", value: pa.waist });
  if (pa?.shoe_size) physicalFields.push({ label: "Shoe Size", value: pa.shoe_size });
  if (pa?.tattoos) physicalFields.push({ label: "Tattoos / Marks", value: pa.tattoos });
  Object.entries(pa?.custom_fields ?? {}).forEach(([label, value]) => {
    const trimmedLabel = label.trim();
    const trimmedValue = value.trim();
    if (trimmedLabel && trimmedValue) {
      physicalFields.push({ label: trimmedLabel, value: trimmedValue });
    }
  });
  if (pa?.distinctive_features) {
    physicalFields.push({ label: "Distinctive Features", value: pa.distinctive_features });
  }
  if (physicalFields.length > 0) {
    groups.push({ title: "Physical Attributes", fields: physicalFields });
  }

  // Professional
  const proFields: DetailField[] = [];
  if (profile.years_of_experience != null) {
    proFields.push({ label: "Years of Experience", value: `${profile.years_of_experience} years` });
  }
  if (profile.specialties && profile.specialties.length > 0) {
    proFields.push({ label: "Specialties", value: profile.specialties.join(", ") });
  }
  if (profile.headline) proFields.push({ label: "Headline", value: profile.headline });
  if (proFields.length > 0) {
    groups.push({ title: "Professional", fields: proFields });
  }

  // Awards & Recognitions
  if (awards.length > 0) {
    groups.push({
      title: "Awards & Recognitions",
      fields: awards.map((a) => ({ label: a.issuer, value: a.name })),
    });
  }

  return groups;
}

export function toPortfolioItems(
  items: PortfolioApiResponse[],
): PortfolioItem[] {
  return items.map((item, index) => {
    const type =
      item.type === "image" ||
      item.type === "video" ||
      item.type === "youtube" ||
      item.type === "instagram" ||
      item.type === "link" ||
      item.type === "document"
        ? item.type
        : "image";
    return {
      id: item.id,
      type,
      category: item.category || "work",
      title: item.title || item.caption || "Untitled work",
      description: item.description || "",
      url: item.url,
      thumbnailUrl:
        item.thumbnail_url ||
        (type === "image"
          ? item.url
          : type === "youtube"
            ? getYouTubeThumbnail(item.url) ?? undefined
            : undefined),
      mimeType: item.mime_type,
      fileName: item.file_name,
      fileSize: item.file_size,
      duration: item.duration ? `${Math.floor(item.duration / 60)}:${String(Math.floor(item.duration % 60)).padStart(2, "0")}` : undefined,
      embedUrl: item.embed_url,
      profileHighlightType: item.profile_highlight_type,
      isFeatured: !!item.is_pinned,
      sortOrder: index,
      skills: [],
      likesCount: item.likes_count ?? 0,
      isLiked: !!item.is_liked_by_me,
      viewsCount: item.view_count ?? 0,
      visibility: "public",
      createdAt: item.created_at || new Date().toISOString(),
      updatedAt: item.updated_at || item.created_at || new Date().toISOString(),
    };
  });
}

export function toExperienceItems(
  credits: Credit[],
  achievements: Achievement[] = [],
): ExperienceItem[] {
  const creditItems = credits
    .filter((c) => c.type === "credit")
    .map((c) => ({
      id: c._id,
      year: c.year,
      role: c.role_played || "",
      platform: c.platform,
      company: [c.project_name, c.director].filter(Boolean).join(" • "),
      projectName: c.project_name,
      director: c.director,
      creditUrl: c.credit_url,
      mediaUrl: c.media_url || c.proof_url || c.credit_url,
      description: c.description || "",
    }));

  const achievementCreditItems = achievements
    .filter((achievement) => achievement.type === "credit")
    .map((achievement) => {
      const projectName = achievement.project_name || achievement.title;
      return {
        id: achievement._id,
        year: achievement.year,
        role: achievement.role_played || achievement.role_level || "",
        platform:
          achievement.platform ||
          achievement.organization ||
          achievement.institution ||
          achievement.awarding_body,
        company: [projectName, achievement.director].filter(Boolean).join(" • "),
        projectName,
        director: achievement.director,
        creditUrl: achievement.credit_url,
        mediaUrl:
          achievement.media_url ||
          achievement.proof_url ||
          achievement.credit_url,
        description: achievement.description || "",
      };
    });

  const itemsById = new Map(
    [...creditItems, ...achievementCreditItems].map((item) => [item.id, item]),
  );

  return [...itemsById.values()].sort((a, b) => {
    if (!a.year && !b.year) return 0;
    if (!a.year) return 1;
    if (!b.year) return -1;
    return b.year - a.year;
  });
}

export function toAwardItems(awards: Award[]): AwardItem[] {
  return awards.map((a) => ({
    id: a._id,
    name: a.title,
    issuer: a.awarding_body || "",
    year: a.year,
    description: a.description,
    mediaUrl: a.media_url || a.proof_url,
    linkUrl: a.credit_url || a.proof_url,
  }));
}

export function toReviewItems(testimonials: Testimonial[]): ReviewItem[] {
  return testimonials.map((t) => ({
    id: t._id,
    name: t.author_name,
    role: [t.author_role, t.author_company].filter(Boolean).join(", "),
    rating:
      typeof t.rating === "number" &&
      Number.isFinite(t.rating) &&
      t.rating >= 1 &&
      t.rating <= 5
        ? t.rating
        : 0,
    when: formatRelativeTime(t.created_at),
    quote: t.content || "",
  }));
}

export function computeRating(testimonials: Testimonial[]): {
  average: number;
  count: number;
} {
  const ratings = testimonials
    .map((testimonial) => testimonial.rating)
    .filter(
      (rating): rating is number =>
        typeof rating === "number" &&
        Number.isFinite(rating) &&
        rating >= 1 &&
        rating <= 5,
    );
  if (ratings.length === 0) return { average: 0, count: 0 };
  const sum = ratings.reduce((total, rating) => total + rating, 0);
  return { average: Number((sum / ratings.length).toFixed(1)), count: ratings.length };
}
