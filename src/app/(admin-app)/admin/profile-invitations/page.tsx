"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  ExternalLink,
  Mail,
  Search,
  Send,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  profileInvitationApi,
  type ProfileInvitationRow,
  type ProfileInvitationSummary,
} from "@/lib/api/profile-extraction";
import {
  useShareProfile,
  type PreparedWhatsAppShare,
} from "@/hooks/use-share-profile";
import { copyTextToClipboard, type ShareProfileTarget } from "@/lib/share";
import { ProfileWorkflowNav } from "@/components/admin/profile-workflow-nav";
import { InvitationProfilePreview } from "./InvitationProfilePreview";

type InvitationDetail = ProfileInvitationRow & {
  profile: Record<string, unknown>;
  suggestions?: {
    username?: string | null;
    headline?: string | null;
    about?: string | null;
    professions?: string[];
  };
  contact_details: { email?: string | null; phone?: string | null };
  claim_expires_at: string | null;
  claim_url: string | null;
  invitation_created_at: string | null;
  claimed_at: string | null;
  first_visit_at: string | null;
  last_visit_at: string | null;
  invitation_attempt_count: number;
  created_by: { id: string; email?: string; username?: string } | string;
  last_invitation_sent_by: { id: string; email?: string; username?: string } | string | null;
  claimed_username: string | null;
  experience_entries: unknown[];
  portfolio_entries: unknown[];
  otp_verified: boolean;
  activity: { event: string; actor_id: string | null; actor_type: string; created_at: string }[];
  admin_notes: { admin_id: string; content: string; created_at: string }[];
};

type AnalyticsData = {
  invitations_sent_over_time: { _id: string; count: number }[];
  profiles_claimed_over_time: { _id: string; count: number }[];
  conversion_by_channel: { channel: string; sent: number; claimed: number; conversion_rate: number }[];
  conversion_by_profession: { profession: string; profiles: number; claimed: number; conversion_rate: number }[];
  average_time_to_claim_days: number;
  failed_invitation_attempts: number;
  pending_invitations_by_age: { _id: number | string; count: number }[];
};

type ActivityPage = {
  items: { profile_id: string; talent_name: string; event: string; actor_id: string | null; actor_type: string; created_at: string }[];
  page: number;
  total: number;
  total_pages: number;
};

type ConfirmAction = {
  title: string;
  description: string;
  run: () => Promise<void>;
} | null;

type PendingWhatsAppShare = {
  invitationId: string;
  talentName: string;
  prepared: PreparedWhatsAppShare;
};

const STATUS_OPTIONS = [
  ["all", "All claim statuses"],
  ["unclaimed", "Unclaimed"],
  ["claim_initiated", "Claim initiated"],
  ["claimed", "Claimed"],
  ["expired", "Expired"],
  ["revoked", "Revoked"],
] as const;
const DELIVERY_OPTIONS = [
  ["all", "All invitation statuses"],
  ["not_sent", "Not sent"],
  ["sent", "Sent"],
  ["delivered", "Delivered"],
  ["opened", "Opened"],
  ["failed", "Failed"],
] as const;

function dateLabel(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusTone(value: string) {
  if (["claimed", "opened", "sent", "delivered"].includes(value)) return "bg-emerald-100 text-emerald-800";
  if (["expired", "failed", "revoked"].includes(value)) return "bg-rose-100 text-rose-800";
  if (["claim_initiated"].includes(value)) return "bg-blue-100 text-blue-800";
  return "bg-muted text-muted-foreground";
}

function downloadCsv(rows: ProfileInvitationRow[]) {
  const columns: (keyof ProfileInvitationRow)[] = [
    "profile_id",
    "talent_name",
    "profession",
    "email",
    "phone",
    "created_at",
    "invitation_sent_at",
    "invitation_channel",
    "invitation_status",
    "claim_status",
    "claimed_at",
  ];
  const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const csv = [
    columns.join(","),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "profile-invitations.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ProfileInvitationsPage() {
  const invitationShare = useShareProfile({
    target: { role: "talent", slug: "invitation", name: "Talent" },
    source: "admin_profile_invitation",
    trackEvents: false,
  });
  const [activeTab, setActiveTab] = useState("all");
  const [summary, setSummary] = useState<ProfileInvitationSummary | null>(null);
  const [pageData, setPageData] = useState<{
    items: ProfileInvitationRow[];
    page: number;
    total: number;
    total_pages: number;
  }>({ items: [], page: 1, total: 0, total_pages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [claimStatus, setClaimStatus] = useState("all");
  const [invitationStatus, setInvitationStatus] = useState("all");
  const [profession, setProfession] = useState("");
  const [channel, setChannel] = useState("all");
  const [createdBy, setCreatedBy] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [invitedFrom, setInvitedFrom] = useState("");
  const [invitedTo, setInvitedTo] = useState("");
  const [claimedFrom, setClaimedFrom] = useState("");
  const [claimedTo, setClaimedTo] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<ProfileInvitationRow | null>(null);
  const [detail, setDetail] = useState<InvitationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [note, setNote] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [analyticsFrom, setAnalyticsFrom] = useState("");
  const [analyticsTo, setAnalyticsTo] = useState("");
  const [activity, setActivity] = useState<ActivityPage | null>(null);
  const [activityPage, setActivityPage] = useState(1);
  const [analyticsError, setAnalyticsError] = useState("");
  const [activityError, setActivityError] = useState("");
  const [preparingWhatsAppId, setPreparingWhatsAppId] = useState<string | null>(null);
  const [pendingWhatsAppShare, setPendingWhatsAppShare] = useState<PendingWhatsAppShare | null>(null);
  const whatsappPreparingRef = useRef(false);

  const loadPage = useCallback(async (nextPage = 1) => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string | number> = {
        page: nextPage,
        limit: 20,
        sort_by: sortBy,
        sort_order: sortOrder,
      };
      if (search.trim()) params.search = search.trim();
      if (claimStatus !== "all") params.claim_status = claimStatus;
      if (invitationStatus !== "all") params.invitation_status = invitationStatus;
      if (profession.trim()) params.profession = profession.trim();
      if (channel !== "all") params.channel = channel;
      if (createdBy.trim()) params.created_by = createdBy.trim();
      if (createdFrom) params.created_from = createdFrom;
      if (createdTo) params.created_to = createdTo;
      if (invitedFrom) params.invited_from = invitedFrom;
      if (invitedTo) params.invited_to = invitedTo;
      if (claimedFrom) params.claimed_from = claimedFrom;
      if (claimedTo) params.claimed_to = claimedTo;
      const [result, summaryResult] = await Promise.all([
        profileInvitationApi.list(params),
        profileInvitationApi.summary(),
      ]);
      setPageData(result);
      setSummary(summaryResult);
      setSelectedIds((previous) => previous.filter((id) => result.items.some((item) => item._id === id)));
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Could not load profile invitations.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [
    search,
    claimStatus,
    invitationStatus,
    profession,
    channel,
    createdBy,
    createdFrom,
    createdTo,
    invitedFrom,
    invitedTo,
    claimedFrom,
    claimedTo,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    // Loading page state is the synchronization effect for the active filters.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPage(1);
  }, [loadPage]);

  useEffect(() => {
    if (!selectedRecord) return;
    let active = true;
    profileInvitationApi.details(selectedRecord._id)
      .then((result) => { if (active) setDetail(result); })
      .catch((requestError: unknown) => {
        if (active) toast.error(requestError instanceof Error ? requestError.message : "Could not load invitation details.");
      })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedRecord]);

  useEffect(() => {
    if (activeTab !== "analytics") return;
    profileInvitationApi.analytics(analyticsFrom || undefined, analyticsTo || undefined)
      .then((result) => { setAnalytics(result); setAnalyticsError(""); })
      .catch((requestError: unknown) => {
        const message = requestError instanceof Error ? requestError.message : "Could not load analytics.";
        setAnalyticsError(message);
        toast.error(message);
      });
  }, [activeTab, analyticsFrom, analyticsTo]);

  useEffect(() => {
    if (activeTab !== "activity") return;
    profileInvitationApi.activity(activityPage)
      .then((result) => { setActivity(result); setActivityError(""); })
      .catch((requestError: unknown) => {
        const message = requestError instanceof Error ? requestError.message : "Could not load activity.";
        setActivityError(message);
        toast.error(message);
      });
  }, [activeTab, activityPage]);

  const selectedRows = useMemo(
    () => pageData.items.filter((item) => selectedIds.includes(item._id)),
    [pageData.items, selectedIds],
  );
  const unclaimedSelection = selectedRows.filter((item) => item.claim_status !== "claimed");

  const openDetails = (record: ProfileInvitationRow) => {
    setDetailLoading(true);
    setSelectedRecord(record);
  };

  const refresh = async () => {
    await loadPage(pageData.page || 1);
    if (selectedRecord) {
      try {
        setDetail(await profileInvitationApi.details(selectedRecord._id));
      } catch (requestError) {
        toast.error(requestError instanceof Error ? requestError.message : "Could not refresh invitation details.");
      }
    }
  };

  const runConfirmed = (title: string, description: string, run: () => Promise<void>) => {
    setConfirmAction({ title, description, run });
  };

  const runAction = async (action: () => Promise<void>) => {
    setActionBusy(true);
    try {
      await action();
      await refresh();
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : "The action failed.");
    } finally {
      setActionBusy(false);
      setConfirmAction(null);
    }
  };

  const recordWhatsAppShare = (invitationId: string) => {
    void profileInvitationApi.whatsappShare(invitationId).catch((requestError: unknown) => {
      toast.error(requestError instanceof Error
        ? requestError.message
        : "Could not record the WhatsApp share activity.");
    });
  };

  const sharePreparedInvitation = () => {
    const pending = pendingWhatsAppShare;
    if (!pending || invitationShare.isBusy) return;

    const sharePromise = invitationShare.sharePreparedWhatsApp(pending.prepared);
    recordWhatsAppShare(pending.invitationId);
    void sharePromise.then((shared) => {
      if (shared) setPendingWhatsAppShare(null);
    });
  };

  const openPreparedInvitationInWhatsApp = () => {
    const pending = pendingWhatsAppShare;
    if (!pending) return;

    if (invitationShare.openPreparedWhatsAppLink(pending.prepared)) {
      recordWhatsAppShare(pending.invitationId);
      setPendingWhatsAppShare(null);
    }
  };

  const copyPreparedInvitationMessage = async () => {
    const pending = pendingWhatsAppShare;
    if (!pending) return;

    try {
      const copied = await copyTextToClipboard(pending.prepared.text);
      if (!copied) {
        toast.error("Couldn't copy the invitation message. You can select and copy the link above.");
        return;
      }

      toast.success("Invitation message copied.");
      try {
        await profileInvitationApi.messageCopied(pending.invitationId);
      } catch {
        toast.error("The message was copied, but its activity could not be recorded.");
      }
    } catch (requestError) {
      toast.error(requestError instanceof Error
        ? requestError.message
        : "Could not copy the invitation message.");
    }
  };

  const copyLink = async (record: ProfileInvitationRow) => {
    const { claim_url } = await profileInvitationApi.copyLink(record._id);
    await navigator.clipboard.writeText(claim_url);
    toast.success("Invitation link copied.");
    if (selectedRecord?._id === record._id) setDetail(await profileInvitationApi.details(record._id));
  };

  const openPublicProfile = async (record: ProfileInvitationRow) => {
    const profileWindow = window.open("about:blank", "_blank");
    if (!profileWindow) throw new Error("Allow pop-ups to open the public talent profile.");
    profileWindow.opener = null;
    try {
      const result = await profileInvitationApi.details(record._id);
      if (!result.claimed_username) throw new Error("The claimed profile does not have a public username available.");
      profileWindow.location.href = `/talent/${encodeURIComponent(result.claimed_username)}`;
    } catch (requestError) {
      profileWindow.close();
      throw requestError;
    }
  };

  const handleAction = async (record: ProfileInvitationRow, action: string) => {
    try {
      if (action === "history" || action === "claim-activity") openDetails(record);
      if (action === "preview") openDetails(record);
      if (action === "edit") window.location.assign(`/admin/profile-extraction?id=${encodeURIComponent(record._id)}`);
      if (action === "public") await openPublicProfile(record);
      if (action === "copy-link") await copyLink(record);
      if (action === "copy-message") {
        const { claim_url } = await profileInvitationApi.copyLink(record._id);
        const message = `Hi ${record.talent_name}, your Morporfiil profile is ready. Claim it here: ${claim_url}`;
        await navigator.clipboard.writeText(message);
        await profileInvitationApi.messageCopied(record._id);
        toast.success("Invitation message copied.");
      }
      if (action === "send") runConfirmed("Send invitation?", `Send the profile claim invitation to ${record.email ?? "the saved recipient"}?`, () => runAction(async () => { await profileInvitationApi.send(record._id); toast.success("Invitation sent."); }));
      if (action === "resend") runConfirmed("Resend invitation?", `Send another invitation email to ${record.email ?? "the saved recipient"}?`, () => runAction(async () => { await profileInvitationApi.resend(record._id); toast.success("Invitation resent."); }));
      if (action === "regenerate") runConfirmed("Generate a new invitation link?", "The current link will stop working and a new link will be emailed.", () => runAction(async () => { await profileInvitationApi.regenerate(record._id); toast.success("New invitation link generated and sent."); }));
      if (action === "whatsapp") {
        if (whatsappPreparingRef.current || pendingWhatsAppShare || invitationShare.isBusy) return;
        whatsappPreparingRef.current = true;
        setPreparingWhatsAppId(record._id);
        toast.info("Preparing invitation share…");
        try {
          const detail = await profileInvitationApi.details(record._id);
          const claim_url = typeof detail.claim_url === "string" ? detail.claim_url : "";
          if (!claim_url) throw new Error("The invitation claim link could not be loaded.");
          const profileUsername =
            typeof detail.profile?.username === "string" ? detail.profile.username.trim() : "";
          const suggestedUsername =
            typeof detail.suggestions?.username === "string" ? detail.suggestions.username.trim() : "";

          const message = `Hi ${record.talent_name}, your Morporfiil profile is ready. Claim it here: ${claim_url}`;
          const target: ShareProfileTarget = {
            role: "talent",
            slug: profileUsername || suggestedUsername,
            name: record.talent_name,
            headline: record.profession,
            photoUrl: record.profile_photo ?? undefined,
          };
          const prepared = await invitationShare.prepareWhatsAppShare(target, claim_url, message);
          setPendingWhatsAppShare({
            invitationId: record._id,
            talentName: record.talent_name,
            prepared,
          });
        } finally {
          whatsappPreparingRef.current = false;
          setPreparingWhatsAppId(null);
        }
        return;
      }
      if (action === "extend") runConfirmed("Extend invitation expiry?", "Add 7 days to this invitation's expiration date.", () => runAction(async () => { await profileInvitationApi.extend(record._id, 7); toast.success("Invitation expiry extended by 7 days."); }));
      if (action === "revoke") runConfirmed("Revoke invitation?", "The invitation link and any in-progress claim session will stop working.", () => runAction(async () => { await profileInvitationApi.revoke(record._id); toast.success("Invitation revoked."); }));
      if (action === "delete") runConfirmed("Delete unclaimed profile?", "This permanently removes the unclaimed profile draft and cannot be undone.", () => runAction(async () => { await profileInvitationApi.deleteUnclaimed(record._id); toast.success("Unclaimed profile deleted."); }));
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : "The action failed.");
    }
  };

  const resetFilters = () => {
    setSearch("");
    setClaimStatus("all");
    setInvitationStatus("all");
    setProfession("");
    setChannel("all");
    setCreatedBy("");
    setCreatedFrom("");
    setCreatedTo("");
    setInvitedFrom("");
    setInvitedTo("");
    setClaimedFrom("");
    setClaimedTo("");
    setSortBy("created_at");
    setSortOrder("desc");
  };

  const performBulk = (kind: "send" | "resend" | "extend" | "revoke" | "export") => {
    const targets = kind === "send"
      ? unclaimedSelection.filter((item) => item.email && item.invitation_status === "not_sent")
      : kind === "resend"
        ? unclaimedSelection.filter((item) => item.email && item.invitation_status !== "not_sent")
        : kind === "extend"
          ? unclaimedSelection.filter((item) => item.claim_status === "expired" || (item.claim_status === "claim_initiated" && item.has_active_claim_link))
          : unclaimedSelection;
    const ids = targets.map((item) => item._id);
    if (kind === "export") {
      runConfirmed("Export selected profiles?", "The CSV will include profile contact and invitation status data.", () => runAction(async () => {
        const rows = await profileInvitationApi.export(selectedIds);
        downloadCsv(rows);
        toast.success(`${rows.length} records exported.`);
      }));
      return;
    }
    if (ids.length === 0) {
      toast.error("No selected profiles are eligible for this action.");
      return;
    }
    const label = { send: "Send invitations", resend: "Resend invitations", extend: "Extend invitation expiry", revoke: "Revoke invitations" }[kind];
    runConfirmed(`${label}?`, `This action will apply to ${ids.length} selected unclaimed profile(s).`, () => runAction(async () => {
      const results = await Promise.allSettled(ids.map((id) => {
        if (kind === "send") return profileInvitationApi.send(id);
        if (kind === "resend") return profileInvitationApi.resend(id);
        if (kind === "extend") return profileInvitationApi.extend(id, 7);
        return profileInvitationApi.revoke(id);
      }));
      const failed = results.filter((result) => result.status === "rejected").length;
      if (failed) toast.error(`${ids.length - failed} succeeded; ${failed} failed.`);
      else toast.success(`${label} completed for ${ids.length} profile(s).`);
      setSelectedIds([]);
    }));
  };

  const submitNote = async () => {
    if (!detail || !note.trim()) return;
    try {
      await profileInvitationApi.addNote(detail._id, note);
      setNote("");
      setDetail(await profileInvitationApi.details(detail._id));
      toast.success("Admin note added.");
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : "Could not add note.");
    }
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]);
  };

  const allCurrentSelected = pageData.items.length > 0 && pageData.items.every((item) => selectedIds.includes(item._id));
  const toggleAllCurrent = () => setSelectedIds((previous) => allCurrentSelected
    ? previous.filter((id) => !pageData.items.some((row) => row._id === id))
    : [...new Set([...previous, ...pageData.items.filter((row) => row.claim_status !== "claimed").map((row) => row._id)])]);

  const stats = summary ? [
    ["Total profiles created", summary.total_profiles, Users],
    ["Invitations sent", summary.invitations_sent, Send],
    ["Invitations not sent", summary.invitations_not_sent, Mail],
    ["Invitations opened", summary.invitations_opened, ExternalLink],
    ["Profiles claimed", summary.profiles_claimed, Check],
    ["Pending claims", summary.pending_claims, Activity],
    ["Expired invitations", summary.expired_invitations, Activity],
    ["Claim conversion rate", `${summary.claim_conversion_rate}%`, BarChart3],
  ] as const : [];

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold">Profile Invitations</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage claim invitations and track profile activation.</p>
        </div>
        <ProfileWorkflowNav activeStep={3} />
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {summary ? stats.map(([label, value, Icon]) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-4">
              <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>
              <Icon className="size-5 text-muted-foreground" />
            </CardContent>
          </Card>
        )) : Array.from({ length: 8 }, (_, index) => (
          <Card key={index} aria-hidden="true">
            <CardContent className="flex items-center justify-between p-4">
              <div className="space-y-2">
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                <div className="h-7 w-16 animate-pulse rounded bg-muted" />
              </div>
              <div className="size-5 animate-pulse rounded bg-muted" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="all">All Invitations</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="activity">Activity Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1">
                <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search name, email, phone or profile ID" value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <Select value={claimStatus} onValueChange={setClaimStatus}><SelectTrigger className="w-[185px]"><SelectValue /></SelectTrigger><SelectContent>{STATUS_OPTIONS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
              <Select value={invitationStatus} onValueChange={setInvitationStatus}><SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger><SelectContent>{DELIVERY_OPTIONS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
              <Select value={channel} onValueChange={setChannel}><SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All channels</SelectItem><SelectItem value="email">Email</SelectItem><SelectItem value="whatsapp">WhatsApp</SelectItem></SelectContent></Select>
              <Select value={sortBy} onValueChange={setSortBy}><SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="created_at">Profile creation</SelectItem><SelectItem value="last_activity">Last activity</SelectItem><SelectItem value="invitation_sent_at">Invitation date</SelectItem><SelectItem value="claimed_at">Claim date</SelectItem><SelectItem value="name">Talent name</SelectItem></SelectContent></Select>
              <Select value={sortOrder} onValueChange={setSortOrder}><SelectTrigger className="w-[110px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="desc">Newest first</SelectItem><SelectItem value="asc">Oldest first</SelectItem></SelectContent></Select>
              <Button variant="outline" onClick={resetFilters}>Reset filters</Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Input placeholder="Profession" value={profession} onChange={(event) => setProfession(event.target.value)} />
              <Input placeholder="Created by admin ID" value={createdBy} onChange={(event) => setCreatedBy(event.target.value)} />
              <Input type="date" aria-label="Profile created from" value={createdFrom} onChange={(event) => setCreatedFrom(event.target.value)} />
              <Input type="date" aria-label="Profile created to" value={createdTo} onChange={(event) => setCreatedTo(event.target.value)} />
              <Input type="date" aria-label="Invitation sent from" value={invitedFrom} onChange={(event) => setInvitedFrom(event.target.value)} />
              <Input type="date" aria-label="Invitation sent to" value={invitedTo} onChange={(event) => setInvitedTo(event.target.value)} />
              <Input type="date" aria-label="Claimed from" value={claimedFrom} onChange={(event) => setClaimedFrom(event.target.value)} />
              <Input type="date" aria-label="Claimed to" value={claimedTo} onChange={(event) => setClaimedTo(event.target.value)} />
            </div>
          </div>

          {selectedRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3">
              <span className="mr-2 text-sm">{selectedRows.length} selected</span>
              <Button size="sm" onClick={() => performBulk("send")} disabled={!unclaimedSelection.length}>Send invitations</Button>
              <Button size="sm" variant="outline" onClick={() => performBulk("resend")} disabled={!unclaimedSelection.length}>Resend</Button>
              <Button size="sm" variant="outline" onClick={() => performBulk("extend")} disabled={!unclaimedSelection.length}>Extend expiry</Button>
              <Button size="sm" variant="destructive" onClick={() => performBulk("revoke")} disabled={!unclaimedSelection.length}>Revoke</Button>
              <Button size="sm" variant="outline" onClick={() => performBulk("export")}>Export CSV</Button>
              <span className="text-xs text-muted-foreground">Claimed profiles are excluded from bulk invitation actions.</span>
            </div>
          )}

          <div className="overflow-x-auto overscroll-x-contain rounded-lg border">
            <table className="w-full min-w-[1280px] text-left text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="p-3"><input type="checkbox" aria-label="Select all unclaimed on this page" checked={allCurrentSelected} onChange={toggleAllCurrent} /></th>
                  <th className="p-3">Profile picture</th><th className="p-3">Talent name</th><th className="p-3">Profession</th><th className="p-3">Email</th><th className="p-3">Phone</th>
                  <th className="p-3">Profile created</th><th className="p-3">Invitation sent</th><th className="p-3">Channel</th><th className="p-3">Delivery status</th><th className="p-3">Claim status</th><th className="p-3">Last activity</th><th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? Array.from({ length: 5 }, (_, index) => <tr key={index}><td className="p-4 text-muted-foreground" colSpan={13}>Loading profile invitations…</td></tr>)
                  : error ? <tr><td className="p-10 text-center text-destructive" colSpan={13}>{error} <Button variant="link" onClick={() => void loadPage(pageData.page)}>Retry</Button></td></tr>
                    : pageData.items.length === 0 ? <tr><td className="p-12 text-center text-muted-foreground" colSpan={13}>No profile invitations match the current filters.</td></tr>
                      : pageData.items.map((row) => (
                        <tr key={row._id} className="border-t hover:bg-muted/30">
                          <td className="p-3"><input type="checkbox" aria-label={`Select ${row.talent_name}`} disabled={row.claim_status === "claimed"} checked={selectedIds.includes(row._id)} onChange={() => toggleSelected(row._id)} /></td>
                          <td className="p-3"><Avatar className="size-9"><AvatarImage src={row.profile_photo ?? undefined} /><AvatarFallback>{row.talent_name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar></td>
                          <td className="p-3"><button className="font-medium hover:underline" onClick={() => openDetails(row)}>{row.talent_name}</button><p className="text-xs text-muted-foreground">{row.profile_id}</p></td>
                          <td className="p-3">{row.profession || "—"}</td><td className="p-3">{row.email || "—"}</td><td className="p-3">{row.phone || "—"}</td>
                          <td className="p-3 whitespace-nowrap">{dateLabel(row.created_at)}</td><td className="p-3 whitespace-nowrap">{dateLabel(row.invitation_sent_at)}</td><td className="p-3 capitalize">{row.invitation_channel}</td>
                          <td className="p-3"><Badge className={statusTone(row.invitation_status)}>{statusLabel(row.invitation_status)}</Badge></td>
                          <td className="p-3"><Badge className={statusTone(row.claim_status)}>{statusLabel(row.claim_status)}</Badge></td><td className="p-3 whitespace-nowrap">{dateLabel(row.last_activity_at)}</td>
                          <td className="p-3">
                            <Select onValueChange={(value) => void handleAction(row, value)}>
                              <SelectTrigger className="h-8 w-[150px]"><SelectValue placeholder={preparingWhatsAppId === row._id ? "Preparing…" : "Actions"} /></SelectTrigger>
                              <SelectContent>
                                {row.claim_status === "claimed" && <SelectItem value="public">View public profile</SelectItem>}
                                <SelectItem value="preview">View profile preview</SelectItem>
                                {!["claimed", "claim_initiated"].includes(row.claim_status) && <SelectItem value="edit">Edit profile</SelectItem>}
                                {row.claim_status !== "claimed" && row.has_active_claim_link && <SelectItem value="copy-link">Copy invitation link</SelectItem>}
                                {row.claim_status !== "claimed" && row.has_active_claim_link && <SelectItem value="copy-message">Copy invitation message</SelectItem>}
                                {row.claim_status !== "claimed" && row.email && row.invitation_status === "not_sent" && <SelectItem value="send">Send invitation via email</SelectItem>}
                                {row.claim_status !== "claimed" && row.has_active_claim_link && <SelectItem value="whatsapp" disabled={Boolean(preparingWhatsAppId || pendingWhatsAppShare || invitationShare.isBusy)}>Share invitation via WhatsApp</SelectItem>}
                                {row.claim_status !== "claimed" && row.email && row.invitation_status !== "not_sent" && <SelectItem value="resend">Resend invitation</SelectItem>}
                                {row.claim_status !== "claimed" && row.email && <SelectItem value="regenerate">Generate a new invitation link</SelectItem>}
                                {row.claim_status !== "claimed" && (row.has_active_claim_link || row.claim_status === "expired") && <SelectItem value="extend">Extend invitation expiry</SelectItem>}
                                {row.claim_status !== "claimed" && row.claim_status !== "revoked" && <SelectItem value="revoke">Revoke invitation</SelectItem>}
                                <SelectItem value="history">View invitation history</SelectItem>
                                <SelectItem value="claim-activity">View claim activity</SelectItem>
                                {row.claim_status !== "claimed" && <SelectItem value="delete">Delete unclaimed profile</SelectItem>}
                              </SelectContent>
                            </Select>
                          </td>
                        </tr>
                      ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{pageData.total} profile(s) · Page {pageData.page} of {Math.max(pageData.total_pages, 1)}</span>
            <div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Previous page" disabled={pageData.page <= 1 || loading} onClick={() => void loadPage(pageData.page - 1)}><ChevronLeft className="size-4" /></Button><Button variant="outline" size="icon" aria-label="Next page" disabled={pageData.page >= pageData.total_pages || loading} onClick={() => void loadPage(pageData.page + 1)}><ChevronRight className="size-4" /></Button></div>
          </div>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">Analytics date range</span><Input type="date" value={analyticsFrom} onChange={(event) => setAnalyticsFrom(event.target.value)} className="w-auto" /><Input type="date" value={analyticsTo} onChange={(event) => setAnalyticsTo(event.target.value)} className="w-auto" /></div>
          {!analytics ? <p className={`py-12 text-center ${analyticsError ? "text-destructive" : "text-muted-foreground"}`}>{analyticsError || "Loading analytics…"}</p> : <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Invitation-to-claim conversion</p><p className="mt-1 text-2xl font-semibold">{summary ? `${summary.claim_conversion_rate}%` : "—"}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Average time to claim</p><p className="mt-1 text-2xl font-semibold">{analytics.average_time_to_claim_days} days</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Failed invitation attempts</p><p className="mt-1 text-2xl font-semibold">{analytics.failed_invitation_attempts}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Pending invitations</p><p className="mt-1 text-2xl font-semibold">{summary?.pending_claims ?? "—"}</p></CardContent></Card>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <AnalyticsBars title="Invitations sent over time" rows={analytics.invitations_sent_over_time} />
              <AnalyticsBars title="Profiles claimed over time" rows={analytics.profiles_claimed_over_time} />
              <AnalyticsRates title="Conversion by invitation channel" rows={analytics.conversion_by_channel.map((item) => ({ label: item.channel, count: item.claimed, rate: item.conversion_rate }))} />
              <AnalyticsRates title="Conversion by profession" rows={analytics.conversion_by_profession.map((item) => ({ label: item.profession, count: item.claimed, rate: item.conversion_rate }))} />
              <div className="rounded-lg border p-4 lg:col-span-2"><h2 className="font-semibold">Pending invitations by age</h2><div className="mt-3 flex flex-wrap gap-3">{analytics.pending_invitations_by_age.map((item) => <Badge key={String(item._id)} variant="outline">{ageBucketLabel(item._id)}: {item.count}</Badge>)}</div></div>
            </div>
          </>}
        </TabsContent>

        <TabsContent value="activity" className="space-y-3">
          {!activity ? <p className={`py-12 text-center ${activityError ? "text-destructive" : "text-muted-foreground"}`}>{activityError || "Loading activity logs…"}</p> : activity.items.length === 0 ? <p className="rounded-lg border py-12 text-center text-muted-foreground">No invitation activity recorded.</p> : <div className="divide-y rounded-lg border">
            {activity.items.map((item, index) => <button key={`${item.profile_id}-${item.created_at}-${index}`} onClick={() => { const row = pageData.items.find((candidate) => candidate._id === item.profile_id); openDetails(row ?? { _id: item.profile_id, profile_id: item.profile_id, talent_name: item.talent_name || item.profile_id, profession: "", profile_photo: null, email: null, phone: null, created_at: null, invitation_sent_at: null, invitation_channel: "email", invitation_status: "not_sent", claim_status: "unclaimed", claimed_at: null, last_activity_at: item.created_at, invitation_sent_count: 0, invitation_link_visits: 0, has_active_claim_link: false, created_by: null }); }} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:bg-muted/30"><span><span className="font-medium">{statusLabel(item.event)}</span><span className="ml-2 text-muted-foreground">· {item.talent_name || item.profile_id}</span><span className="ml-2 text-xs text-muted-foreground">by {item.actor_id || item.actor_type}</span></span><time className="text-xs text-muted-foreground">{dateLabel(item.created_at)}</time></button>)}
          </div>}
          <div className="flex justify-end gap-2"><Button variant="outline" disabled={!activity || activity.page <= 1} onClick={() => setActivityPage((value) => value - 1)}>Previous</Button><span className="self-center text-sm text-muted-foreground">{activity?.page ?? 1} / {Math.max(activity?.total_pages ?? 1, 1)}</span><Button variant="outline" disabled={!activity || activity.page >= activity.total_pages} onClick={() => setActivityPage((value) => value + 1)}>Next</Button></div>
        </TabsContent>
      </Tabs>

      <Sheet open={Boolean(selectedRecord)} onOpenChange={(open) => { if (!open) { setSelectedRecord(null); setDetail(null); } }}>
        <SheetContent side="right" className="w-full overflow-y-auto p-4 sm:max-w-xl sm:p-5">
          {detailLoading ? <div className="py-6 text-muted-foreground">Loading invitation details…</div> : detail ? <>
            <SheetHeader className="border-b border-border/70 p-0 pb-4 pr-8"><SheetTitle>{detail.talent_name}</SheetTitle><SheetDescription>Profile invitation details · {detail.profile_id}</SheetDescription></SheetHeader>
            <div className="space-y-5 pb-6">
              <div className="flex items-center gap-3"><Avatar className="size-14"><AvatarImage src={selectedRecord?.profile_photo ?? undefined} /><AvatarFallback>{detail.talent_name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar><div><p className="font-medium">{detail.profession || "Profession not set"}</p><p className="text-sm text-muted-foreground">{detail.email || "No invitation email"} · {detail.phone || "No phone"}</p></div></div>
              <section className="overflow-hidden rounded-lg border"><div className="border-b px-3 py-2"><h3 className="font-semibold">Profile preview</h3><p className="text-xs text-muted-foreground">{detail.claim_status === "claimed" ? "Current public profile" : "Draft rendered with the public profile component"}</p></div><div className="max-h-[70vh] overflow-y-auto"><InvitationProfilePreview detail={detail} /></div></section>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <DetailField label="Claim status" value={statusLabel(detail.claim_status)} /><DetailField label="Delivery status" value={statusLabel(detail.invitation_status)} />
                <DetailField label="Profile completeness" value={`${profileCompleteness({ ...detail.profile, experience_entries: detail.experience_entries, portfolio_entries: detail.portfolio_entries })}%`} /><DetailField label="Invitation channel" value={detail.invitation_channel} />
                <DetailField label="Profile created" value={dateLabel(detail.created_at)} /><DetailField label="Invitation created" value={dateLabel(detail.invitation_created_at)} />
                <DetailField label="Invitation expires" value={dateLabel(detail.claim_expires_at)} />
                <DetailField label="Invitations sent" value={String(detail.invitation_sent_count)} /><DetailField label="Delivery attempts" value={String(detail.invitation_attempt_count)} />
                <DetailField label="Link visits" value={String(detail.invitation_link_visits)} /><DetailField label="First visit" value={dateLabel(detail.first_visit_at)} />
                <DetailField label="Last visit" value={dateLabel(detail.last_visit_at)} /><DetailField label="OTP verified" value={detail.otp_verified ? "Yes" : "No"} />
                <DetailField label="Claim completed" value={dateLabel(detail.claimed_at)} /><DetailField label="Admin who created profile" value={adminLabel(detail.created_by)} />
                <DetailField label="Admin who sent invitation" value={adminLabel(detail.last_invitation_sent_by)} />
              </div>
              {detail.claim_url && detail.claim_status !== "claimed" && <div className="rounded-lg border p-3"><p className="text-sm font-medium">Current invitation link</p><p className="mt-1 break-all text-xs text-muted-foreground">{detail.claim_url}</p><Button className="mt-3" size="sm" onClick={() => selectedRecord && void copyLink(selectedRecord)}><Clipboard className="mr-2 size-4" />Copy link</Button></div>}
              <section><h3 className="mb-2 font-semibold">Activity timeline</h3>{detail.activity.length ? <ol className="space-y-3 border-l pl-4">{detail.activity.slice().reverse().map((entry, index) => <li key={`${entry.event}-${entry.created_at}-${index}`} className="relative text-sm"><span className="absolute -left-[21px] top-1 size-2 rounded-full bg-primary" /><p>{statusLabel(entry.event)}</p><p className="text-xs text-muted-foreground">{dateLabel(entry.created_at)}{entry.actor_id ? ` · ${entry.actor_id}` : ""}</p></li>)}</ol> : <p className="text-sm text-muted-foreground">No activity recorded.</p>}</section>
              <section><h3 className="mb-2 font-semibold">Internal admin notes</h3><div className="space-y-2">{detail.admin_notes.map((entry, index) => <div key={`${entry.created_at}-${index}`} className="rounded border p-3 text-sm"><p>{entry.content}</p><p className="mt-1 text-xs text-muted-foreground">{entry.admin_id} · {dateLabel(entry.created_at)}</p></div>)}</div><textarea className="mt-3 min-h-20 w-full rounded-md border bg-background p-2 text-sm" placeholder="Add an internal note…" value={note} onChange={(event) => setNote(event.target.value)} /><Button size="sm" className="mt-2" onClick={() => void submitNote()} disabled={!note.trim()}>Add note</Button></section>
              <div className="flex flex-wrap gap-2">{detail.claim_status === "claimed" && detail.claimed_username && <Link href={`/talent/${encodeURIComponent(detail.claimed_username)}`} target="_blank" rel="noopener noreferrer"><Button variant="outline" size="sm">View public profile</Button></Link>}{["unclaimed", "revoked", "expired"].includes(detail.claim_status) && <Link href={`/admin/profile-extraction?id=${encodeURIComponent(detail._id)}`} target="_blank" rel="noopener noreferrer"><Button variant="outline" size="sm">Open in editor and preview</Button></Link>}{detail.claim_status !== "claimed" && !["claim_initiated"].includes(detail.claim_status) && <Link href={`/admin/profile-extraction?id=${encodeURIComponent(detail._id)}`}><Button variant="outline" size="sm">Edit profile</Button></Link>}</div>
            </div>
          </> : <div className="py-6 text-muted-foreground">Select a profile to inspect its invitation.</div>}
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(pendingWhatsAppShare)}
        onOpenChange={(open) => {
          if (!open && !invitationShare.isBusy) setPendingWhatsAppShare(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share invitation via WhatsApp</DialogTitle>
            <DialogDescription>
              The claim link is ready for {pendingWhatsAppShare?.talentName}. Choose a share option;
              the invitation link will be included in the message.
            </DialogDescription>
          </DialogHeader>
          {pendingWhatsAppShare && (
            <div className="space-y-3">
              <p className="break-all rounded-md bg-muted p-3 text-xs text-muted-foreground">
                {pendingWhatsAppShare.prepared.url}
              </p>
              {!pendingWhatsAppShare.prepared.file && (
                <p className="text-sm text-amber-700">
                  The profile card could not be prepared, but you can still share the invitation link.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            {pendingWhatsAppShare?.prepared.mode === "file" && pendingWhatsAppShare.prepared.file && (
              <Button
                disabled={invitationShare.isBusy}
                onClick={sharePreparedInvitation}
              >
                {invitationShare.isBusy ? "Opening share sheet…" : "Share card and link"}
              </Button>
            )}
            <Button
              variant={pendingWhatsAppShare?.prepared.mode === "file" ? "outline" : "default"}
              disabled={invitationShare.isBusy}
              onClick={openPreparedInvitationInWhatsApp}
            >
              Open WhatsApp with link
            </Button>
            <Button
              variant="outline"
              disabled={invitationShare.isBusy}
              onClick={() => void copyPreparedInvitationMessage()}
            >
              <Clipboard className="mr-2 size-4" />
              Copy invitation message
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => { if (!open && !actionBusy) setConfirmAction(null); }}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle><AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={actionBusy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={actionBusy} onClick={(event) => { event.preventDefault(); if (confirmAction) void confirmAction.run(); }}>{actionBusy ? "Working…" : "Confirm"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="break-words font-medium">{value}</p></div>;
}

function adminLabel(value: InvitationDetail["created_by"] | InvitationDetail["last_invitation_sent_by"]) {
  if (!value) return "—";
  if (typeof value === "string") return value;
  return value.email || value.username || value.id;
}

function ageBucketLabel(bucket: number | string) {
  if (typeof bucket !== "number") return "10+ years";
  if (bucket === 0) return "< 1 day";
  if (bucket === 86400000) return "1-6 days";
  if (bucket === 604800000) return "7-29 days";
  return "30 days–10 years";
}

function profileCompleteness(profile: Record<string, unknown>) {
  const keys = ["professional_name", "headline", "about", "profile_photo", "professions", "location", "skills", "languages", "experience_entries", "portfolio_entries"];
  const filled = keys.filter((key) => {
    const value = profile[key];
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  }).length;
  return Math.round((filled / keys.length) * 100);
}

function AnalyticsBars({ title, rows }: { title: string; rows: { _id: string; count: number }[] }) {
  const max = Math.max(...rows.map((item) => item.count), 1);
  return <div className="rounded-lg border p-4"><h2 className="font-semibold">{title}</h2>{rows.length ? <div className="mt-4 space-y-3">{rows.map((item) => <div key={item._id} className="grid grid-cols-[90px_1fr_30px] items-center gap-2 text-xs"><span>{item._id}</span><div className="h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${(item.count / max) * 100}%` }} /></div><span className="text-right">{item.count}</span></div>)}</div> : <p className="mt-4 text-sm text-muted-foreground">No events in this date range.</p>}</div>;
}

function AnalyticsRates({ title, rows }: { title: string; rows: { label: string; count: number; rate: number }[] }) {
  return <div className="rounded-lg border p-4"><h2 className="font-semibold">{title}</h2>{rows.length ? <div className="mt-3 divide-y">{rows.map((item) => <div key={item.label} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate">{item.label}</span><span className="shrink-0 text-muted-foreground">{item.count} claims · {item.rate}%</span></div>)}</div> : <p className="mt-4 text-sm text-muted-foreground">No invitation data yet.</p>}</div>;
}
