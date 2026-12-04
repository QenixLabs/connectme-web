import type { TalentProfile } from "@/lib/api/talent";

type SocialLinks = NonNullable<TalentProfile["social_links"]>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mapLink(
  links: SocialLinks,
  platform: string,
  value: unknown,
): SocialLinks {
  if (!isRecord(value) || typeof value.url !== "string") return links;
  links[platform] = {
    url: value.url,
    visibility:
      typeof value.visibility === "string" && value.visibility.trim()
        ? value.visibility
        : undefined,
    show_on_profile:
      typeof value.show_on_profile === "boolean"
        ? value.show_on_profile
        : undefined,
  };
  return links;
}

export function mapExtractedSocialLinks(value: unknown): SocialLinks | undefined {
  if (Array.isArray(value)) {
    return value.reduce<SocialLinks>((links, item) => {
      if (isRecord(item) && typeof item.platform === "string") {
        mapLink(links, item.platform, item);
      }
      return links;
    }, {});
  }

  if (isRecord(value)) {
    return Object.entries(value).reduce<SocialLinks>(
      (links, [platform, link]) => mapLink(links, platform, link),
      {},
    );
  }

  return undefined;
}
