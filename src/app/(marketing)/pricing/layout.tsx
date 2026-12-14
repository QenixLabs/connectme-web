import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plans & Pricing | Morporfiil",
  description:
    "Hire the best creative talent and pay only for what you need. Free, Pro and Business plans with no hidden fees.",
  openGraph: {
    title: "Plans & Pricing | Morporfiil",
    description:
      "Free, Pro and Business plans for hiring creative talent. No hidden fees, cancel anytime.",
    type: "website",
  },
  twitter: { card: "summary" },
  alternates: { canonical: "/pricing" },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
