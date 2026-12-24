"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Home,
  Image as ImageIcon,
  Gem,
  Award,
  Clapperboard,
  MessageSquare,
  FileText,
  User,
  BarChart3,
  FolderOpen,
} from "lucide-react";
import type {
  TalentProfile,
  TalentSkill,
  PortfolioApiResponse,
  Credit,
  Achievement,
  Testimonial,
  Award as AwardType,
} from "@/lib/api/talent";
import type { Campaign } from "@/lib/api/campaigns";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/providers/auth-store-provider";
import { BottomBar } from "@/components/shared/bottom-bar";
import { useTalentNavItems } from "@/hooks/use-talent-nav-items";
import { HeroSection } from "./HeroSection";
import { StatsBento } from "./StatsBento";
import { TalentProfileActions } from "./TalentProfileActions";
import { SocialConnectBar } from "./SocialConnectBar";
import { SignUpLoginBar } from "./SignUpLoginBar";
import {
  AboutSection,
  CreditsSection,
  SkillsSection,
  ReviewsSection,
  AwardsSection,
  DetailsSection,
  MediaKitSection,
  AnalyticsSection,
  PublicPortfolioSections,
  PublicDocumentsSection,
} from "./sections";
import {
  toExperienceItems,
  toAwardItems,
  toReviewItems,
  toPortfolioItems,
} from "./data";
import { MediaLightbox } from "@/components/portfolio/MediaLightbox";

const tabItems = [
  { id: "overview", icon: Home, label: "Overview" },
  { id: "portfolio", icon: ImageIcon, label: "Portfolio" },
  { id: "skills", icon: Gem, label: "Skills" },
  { id: "details", icon: User, label: "Details" },
  { id: "awards", icon: Award, label: "Awards" },
  { id: "credits", icon: Clapperboard, label: "Credits" },
  { id: "reviews", icon: MessageSquare, label: "Reviews" },
  { id: "media", icon: FolderOpen, label: "Media Kit" },
  { id: "analytics", icon: BarChart3, label: "Analytics" },
];

export function TalentProfileView({
  profile,
  portfolioItems,
  credits,
  creditAchievements,
  testimonials,
  awards,
  viewerRole,
  campaigns,
  reportUser,
  previewMode = false,
}: {
  profile: TalentProfile;
  portfolioItems: PortfolioApiResponse[];
  credits: Credit[];
  creditAchievements?: Achievement[];
  testimonials: Testimonial[];
  awards: AwardType[];
  viewerRole: "talent" | "recruiter" | "admin" | null;
  campaigns?: Campaign[];
  reportUser?: { userId: string; name: string };
  previewMode?: boolean;
}) {
  const authUser = useAuthStore((s) => s.user);
  const router = useRouter();
  const navItems = useTalentNavItems();
  const mobileNavItems = ["Home", "Network", "Opportunities", "Messages", "Profile"].flatMap(
    (label) => {
      const item = navItems.find((navItem) => navItem.label === label);
      return item ? [item] : [];
    },
  );
  const isOwner =
    viewerRole === "talent" &&
    !!authUser?.username &&
    profile.username === authUser.username;
  const achievementsHref = `/talent/${encodeURIComponent(profile.username)}/achievements`;
  const creditsHref = `/talent/${encodeURIComponent(profile.username)}/credits`;

  const creditItems = useMemo(
    () => toExperienceItems(credits, creditAchievements ?? []),
    [credits, creditAchievements],
  );
  const awardItems = useMemo(() => toAwardItems(awards), [awards]);
  const reviewItems = useMemo(() => toReviewItems(testimonials), [testimonials]);
  const skills = useMemo<TalentSkill[]>(
    () =>
      [...(profile.skills || [])]
        .sort((left, right) => left.order - right.order)
        .map((skill, index) => ({ ...skill, order: skill.order ?? index })),
    [profile],
  );

  const publicMediaItems = useMemo(
    () => toPortfolioItems(
      portfolioItems.filter(
        (item) => item.type === "image" || item.type === "video" || item.type === "youtube",
      ),
    ),
    [portfolioItems],
  );
  const publicViewerItems = useMemo(() => toPortfolioItems(portfolioItems), [portfolioItems]);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxItemId, setLightboxItemId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState("overview");
  const tabScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = tabScrollRef.current;
    if (!container) return;
    const activeBtn = container.querySelector(`[data-tab="${activeTab}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [activeTab]);

  const handleOpenLightbox = useCallback((itemId: string) => {
    setLightboxItemId(itemId);
    setLightboxOpen(true);
  }, []);

  return (
    <>
      <div className="public-talent-profile mx-auto w-full max-w-5xl bg-background pb-24 text-foreground">
        {/* Cover + identity band */}
        <HeroSection
          profile={profile}
          viewerRole={viewerRole}
          isOwner={isOwner}
          statsOverlap
          previewMode={previewMode}
        />

        {/* Stats card overlapping the identity band (pure-white reference) */}
        <div className="relative z-10 -mt-9 px-5">
          <StatsBento profile={profile} testimonials={testimonials} />
        </div>

      <div className="space-y-2.5 px-5 pt-3">

        {/* CTA + secondary buttons */}
        {!previewMode && (
          <TalentProfileActions
            profile={profile}
            viewerRole={viewerRole}
            campaigns={campaigns}
            testimonials={testimonials}
            reportUser={reportUser}
          />
        )}

        {/* Social connect */}
        <SocialConnectBar profile={profile} />

        {/* Tab bar */}
        <nav
          ref={tabScrollRef}
            aria-label="Profile sections"
            className="no-scrollbar flex snap-x snap-mandatory items-end gap-1 overflow-x-auto rounded-[20px] border border-border/60 bg-white/95 px-1.5 py-2 shadow-[0_6px_24px_rgba(15,23,42,0.05)]"
        >
          {tabItems.filter((item) => !previewMode || item.id !== "analytics").map((t) => (
            <button
              key={t.id}
              data-tab={t.id}
              aria-current={activeTab === t.id ? "page" : undefined}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "min-w-[76px] flex-1 snap-center flex flex-col items-center gap-1 rounded-xl px-2 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeTab === t.id
                   ? "bg-blue-50 text-[#2563EB]"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
              <span className="text-[10px] font-semibold">{t.label}</span>
            </button>
          ))}
        </nav>

        {/* Tab content */}
        {activeTab === "overview" && (
           <div className="space-y-2.5">
            <AboutSection bio={profile.about || ""} />
            <SkillsSection skills={skills} />
            {(isOwner || publicMediaItems.length > 0) && (
               <div className="flex items-center justify-between gap-3 px-1 py-1">
                 <div className="flex min-w-0 items-center gap-2.5">
                   <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-purple-50 text-[#7C3AED]">
                     <FolderOpen className="size-4" />
                   </span>
                   <div className="min-w-0">
                     <h2 className="text-sm font-bold text-slate-800">Portfolio</h2>
                     <p className="truncate text-[10px] text-muted-foreground">Showcase your strongest work</p>
                   </div>
                 </div>
                 {isOwner && (
                   <Link href="/talent/portfolio/showcase" className="shrink-0 text-[11px] font-bold text-[#2563EB] hover:underline">
                     Manage -&gt;
                   </Link>
                 )}
               </div>
            )}
              <PublicPortfolioSections
                items={portfolioItems}
                username={profile.username}
                onOpenReel={handleOpenLightbox}
              />
             <AwardsSection
               data={awardItems}
               action={previewMode ? undefined : "View All"}
               onAction={previewMode ? undefined : () => router.push(achievementsHref)}
             />
            <CreditsSection
              data={creditItems}
               showViewAll={!previewMode}
               onViewAll={previewMode ? undefined : () => router.push(creditsHref)}
            />
            <ReviewsSection data={reviewItems} />
          </div>
        )}

        {activeTab === "portfolio" && (
         <div className="space-y-2.5">
            {isOwner && (
              <Link href="/talent/portfolio/showcase" className="block rounded-xl border border-border bg-card px-4 py-3 text-center text-sm font-semibold text-brand transition-colors hover:bg-secondary">
                Manage Profile Showcase
              </Link>
             )}
             <PublicPortfolioSections
               items={portfolioItems}
               username={profile.username}
               onOpenReel={handleOpenLightbox}
             />
             <PublicDocumentsSection
               items={portfolioItems}
               username={profile.username}
               onOpen={handleOpenLightbox}
             />
           </div>
        )}

        {activeTab === "skills" && (
         <div className="space-y-2.5">
            <SkillsSection skills={skills} />
          </div>
        )}

        {activeTab === "awards" && (
         <div className="space-y-2.5">
             <AwardsSection
               data={awardItems}
               action={previewMode ? undefined : "View All"}
               onAction={previewMode ? undefined : () => router.push(achievementsHref)}
             />
          </div>
        )}

        {activeTab === "credits" && (
         <div className="space-y-2.5">
            <CreditsSection
              data={creditItems}
              showViewAll={!previewMode}
              onViewAll={previewMode ? undefined : () => router.push(creditsHref)}
            />
          </div>
        )}

        {activeTab === "reviews" && (
         <div className="space-y-2.5">
            <ReviewsSection data={reviewItems} initialShowAll />
          </div>
        )}

        {activeTab === "details" && (
         <div className="space-y-2.5">
            <DetailsSection profile={profile} awards={awardItems} />
          </div>
        )}

        {activeTab === "media" && (
         <div className="space-y-2.5">
            <MediaKitSection profile={profile} />
          </div>
        )}

        {!previewMode && activeTab === "analytics" && (
           <div className="space-y-2.5">
            <AnalyticsSection profile={profile} />
          </div>
        )}

        {/* Footer */}
        <p className="flex items-center justify-center gap-1 pt-1 text-[10px] text-muted-foreground">
          <FileText className="size-3" /> Profile last updated Aug 2026
        </p>
      </div>

      {/* Guest-only sign-up / log-in bar */}
      {!previewMode && <SignUpLoginBar />}
      </div>

      {viewerRole === "talent" && (
        <BottomBar
          navItems={navItems}
          mobileNavItems={mobileNavItems}
          iconOnly
          activeLabel="Profile"
        />
      )}

      <MediaLightbox
        items={publicViewerItems}
        initialItemId={lightboxItemId}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
}
