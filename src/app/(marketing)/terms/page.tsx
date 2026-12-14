import { PublicLegalPage } from "@/components/content/public-legal-page";

export const metadata = {
  title: "Terms & Conditions | Morporfiil",
  description:
    "Review the terms and conditions for using Morporfiil.",
  alternates: { canonical: "/terms" },
};
export default function TermsPage() {
  return <PublicLegalPage documentKey="terms" />;
}
