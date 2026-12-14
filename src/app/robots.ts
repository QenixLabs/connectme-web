import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin/",
          "/auth/",
          "/talent/dashboard",
          "/talent/profile",
          "/talent/settings",
          "/talent/notifications",
          "/talent/portfolio",
          "/talent/opportunities",
          "/talent/applications",
          "/talent/analytics",
          "/talent/billing",
          "/talent/support",
          "/recruiter/dashboard",
          "/recruiter/profile",
          "/recruiter/campaigns",
          "/recruiter/shortlist",
          "/recruiter/requests",
          "/recruiter/analytics",
          "/recruiter/notifications",
          "/recruiter/settings",
          "/recruiter/support",
          "/provider/profile",
          "/provider/billing",
          "/provider/support",
          "/claim-profile",
          "/offline",
          "/banned",
          "/suspended",
        ],
      },
    ],
    sitemap: origin ? `${origin}/sitemap.xml` : undefined,
  };
}
