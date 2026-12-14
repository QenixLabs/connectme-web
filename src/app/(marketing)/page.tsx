import type { Metadata } from "next";
import Script from "next/script";
import { MorporfiilLandingPage } from "@/components/landing/morporfiil-landing-page";
import { getSiteOrigin } from "@/lib/site";

const title = "Morporfiil - People. Talent. Opportunities.";
const description =
  "Morporfiil connects entertainment talent, recruiters, and creative service providers across India.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description: "Where talent connects with opportunities in India's entertainment industry.",
    type: "website",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
  },
  alternates: {
    canonical: "/",
  },
};

export default function MarketingHomePage() {
  const origin = getSiteOrigin();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Morporfiil",
    ...(origin ? { url: origin } : {}),
    description:
      "Morporfiil connects entertainment talent, recruiters, and creative service providers across India.",
  };

  return (
    <>
      <Script
        id="organization-structured-data"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <MorporfiilLandingPage />
    </>
  );
}
