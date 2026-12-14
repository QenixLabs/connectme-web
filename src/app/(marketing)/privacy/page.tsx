import { PublicLegalPage } from "@/components/content/public-legal-page";

export const metadata = {
  title: "Privacy Policy | Morporfiil",
  description:
    "Read how Morporfiil collects, uses, and protects personal information.",
  alternates: { canonical: "/privacy" },
};
export default function PrivacyPage() {
  return <PublicLegalPage documentKey="privacy" />;
}
