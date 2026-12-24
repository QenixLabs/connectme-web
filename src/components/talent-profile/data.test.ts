import { describe, expect, it } from "vitest";
import type {
  Achievement,
  Credit,
  PortfolioApiResponse,
  Testimonial,
} from "@/lib/api/talent";
import { computeRating, toExperienceItems, toPortfolioItems } from "./data";

const testimonial = (rating?: number): Testimonial => ({
  _id: "review-id",
  user_id: "talent-id",
  type: "testimonial",
  author_name: "Reviewer",
  created_at: "2026-01-01T00:00:00.000Z",
  ...(rating === undefined ? {} : { rating }),
});

describe("computeRating", () => {
  it("averages only valid numeric ratings", () => {
    expect(
      computeRating([
        testimonial(4),
        testimonial(5),
        testimonial(),
        testimonial(0),
        testimonial(6),
      ]),
    ).toEqual({ average: 4.5, count: 2 });
  });

  describe("toPortfolioItems", () => {
    it("does not use a video URL as its own poster while preserving image fallbacks", () => {
      const items: PortfolioApiResponse[] = [
        { id: "showreel", type: "video", category: "work", url: "https://cdn.example/showreel.mp4" },
        { id: "photo", type: "image", category: "work", url: "https://cdn.example/photo.jpg" },
        { id: "youtube", type: "youtube", category: "work", url: "https://youtu.be/abcdefghijk" },
      ];

      expect(toPortfolioItems(items).map((item) => item.thumbnailUrl)).toEqual([
        undefined,
        "https://cdn.example/photo.jpg",
        "https://img.youtube.com/vi/abcdefghijk/hqdefault.jpg",
      ]);
    });
  });

  it("returns no rating when there are no rated testimonials", () => {
    expect(computeRating([testimonial()])).toEqual({ average: 0, count: 0 });
  });

  it("includes credit-type achievements in public credits, but not learning milestones", () => {
    const credits: Credit[] = [];
    const achievements: Achievement[] = [
      {
        _id: "training-1",
        user_id: "talent-1",
        type: "training",
        title: "Acting workshop",
        created_at: "2026-01-01T00:00:00.000Z",
      },
      {
        _id: "credit-1",
        user_id: "talent-1",
        type: "credit",
        project_name: "Short Film",
        role_played: "Lead",
        platform: "Indie Films",
        year: 2025,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ];

    expect(toExperienceItems(credits, achievements)).toEqual([
      expect.objectContaining({
        id: "credit-1",
        projectName: "Short Film",
        role: "Lead",
        platform: "Indie Films",
        year: 2025,
      }),
    ]);
  });
});
