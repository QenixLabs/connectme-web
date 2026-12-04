import { describe, expect, it } from "vitest";
import { mapExtractedSocialLinks } from "@/lib/profile-extraction-social-links";

describe("mapExtractedSocialLinks", () => {
  it("maps platform-keyed links from extraction responses", () => {
    expect(
      mapExtractedSocialLinks({
        instagram: {
          url: "https://www.instagram.com/riya_demo24/",
          visibility: "public",
          show_on_profile: true,
        },
        imdb: {
          url: "https://www.imdb.com/name/nm00000000/",
          visibility: "public",
          show_on_profile: true,
        },
      }),
    ).toEqual({
      instagram: {
        url: "https://www.instagram.com/riya_demo24/",
        visibility: "public",
        show_on_profile: true,
      },
      imdb: {
        url: "https://www.imdb.com/name/nm00000000/",
        visibility: "public",
        show_on_profile: true,
      },
    });
  });

  it("continues to map array-form links and ignores malformed entries", () => {
    expect(
      mapExtractedSocialLinks([
        {
          platform: "youtube",
          url: "https://youtube.com/@riyamdemo24",
          visibility: "public",
          show_on_profile: true,
        },
        { platform: "facebook", url: 42 },
        null,
      ]),
    ).toEqual({
      youtube: {
        url: "https://youtube.com/@riyamdemo24",
        visibility: "public",
        show_on_profile: true,
      },
    });
  });

  it("returns undefined for unsupported input", () => {
    expect(mapExtractedSocialLinks(null)).toBeUndefined();
  });
});
