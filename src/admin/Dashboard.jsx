import React, { useEffect, useState, useCallback } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { formatDate } from "../utils/editorial";
import {
  getStatusMeta,
  hasPermission,
} from "../utils/rbac";
import { checkTableExists } from "../utils/cmsService";
import ResponsiveModal from "../components/ResponsiveModal";
import {
  FileText,
  Clock,
  CheckCircle2,
  CalendarClock,
  XCircle,
  Users,
  Eye,
  MessageSquare,
  BookOpen,
  ArrowUpRight,
  AlertTriangle,
  RefreshCw,
  Activity,
  PenTool,
  Calendar,
  Megaphone,
  TrendingUp,
} from "lucide-react";

export default function Dashboard() {
  const outlet = useOutletContext() || {};
  const { role = "Staff Writer", profile } = outlet;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [styleGuideOpen, setStyleGuideOpen] = useState(false);
  const [migrationReady, setMigrationReady] = useState(true);

  const [articles, setArticles] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [comments, setComments] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [eventsCount, setEventsCount] = useState(0);
  const [announcementsCount, setAnnouncementsCount] = useState(0);
  const [messagesCount, setMessagesCount] = useState(0);
  const [monthlyReadership, setMonthlyReadership] = useState(0);
  const [overdueAssignmentsCount, setOverdueAssignmentsCount] = useState(0);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const [
        artRes,
        profRes,
        commRes,
        actRes,
        evRes,
        annRes,
        msgRes,
        hasSiteSettings,
        hasRevisions,
        hasPageViews,
        hasAssignments,
      ] = await Promise.all([
        supabase
          .from("articles")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("*"),
        supabase
          .from("comments")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("activity_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(10),
        supabase.from("events").select("*", { count: "exact", head: true }),
        supabase
          .from("announcements")
          .select("*", { count: "exact", head: true }),
        supabase.from("messages").select("*", { count: "exact", head: true }),
        checkTableExists("site_settings"),
        checkTableExists("article_revisions"),
        checkTableExists("page_views"),
        checkTableExists("editorial_assignments"),
      ]);

      if (hasPageViews) {
        const { count: pvCount } = await supabase
          .from("page_views")
          .select("*", { count: "exact", head: true })
          .gte("created_at", thirtyDaysAgo);
        setMonthlyReadership(pvCount || 0);
      }

      if (hasAssignments) {
        const { data: assignRows } = await supabase
          .from("editorial_assignments")
          .select("deadline, status");
        const now = new Date();
        const overdue = (assignRows || []).filter(
          (a) =>
            !["completed", "cancelled", "submitted"].includes(a.status) &&
            a.deadline &&
            new Date(a.deadline) < now
        ).length;
        setOverdueAssignmentsCount(overdue);
      }

      setArticles(artRes.data || []);
      setProfiles(profRes.data || []);
      setComments(commRes.data || []);
      setActivityLogs(actRes.data || []);
      setEventsCount(evRes.count || 0);
      setAnnouncementsCount(annRes.count || 0);
      setMessagesCount(msgRes.count || 0);
      setMigrationReady(Boolean(hasSiteSettings && hasRevisions));
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  // Compute all real KPI counts from DB records
  const totalArticles = articles.length;
  const totalPublished = articles.filter(
    (a) => (a.status || "published") === "published"
  ).length;
  const totalDrafts = articles.filter((a) => a.status === "draft").length;
  const totalPendingReview = articles.filter((a) =>
    ["pending_review", "in_review"].includes(a.status)
  ).length;
  const totalRevisionRequired = articles.filter(
    (a) => a.status === "revision_required"
  ).length;
  const totalScheduled = articles.filter(
    (a) => a.status === "scheduled"
  ).length;
  const totalRejected = articles.filter((a) => a.status === "rejected").length;
  const totalArchived = articles.filter((a) => a.status === "archived").length;

  const totalContributors = profiles.length;

  const totalViews = articles.reduce(
    (sum, a) => sum + (Number(a.views) || 0),
    0
  );
  const totalEngagement = comments.length + messagesCount;

  const pendingQueue = articles.filter((a) =>
    ["pending_review", "in_review", "revision_required", "approved"].includes(
      a.status
    )
  );
  const scheduledList = articles
    .filter((a) => a.status === "scheduled")
    .sort(
      (a, b) =>
        new Date(a.scheduled_at || a.created_at) -
        new Date(b.scheduled_at || b.created_at)
    )
    .slice(0, 5);
  const mostViewed = [...articles]
    .sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0))
    .slice(0, 5);
  const recentSubmitted = articles.slice(0, 6);

  // Category breakdown for SVG chart
  const categoryMap = {};
  articles.forEach((a) => {
    const cat = a.category || "Uncategorized";
    if (!categoryMap[cat]) {
      categoryMap[cat] = { name: cat, count: 0, views: 0 };
    }
    categoryMap[cat].count += 1;
    categoryMap[cat].views += Number(a.views) || 0;
  });
  const categoryStats = Object.values(categoryMap).sort(
    (a, b) => b.count - a.count
  );
  const maxCatCount = Math.max(1, ...categoryStats.map((c) => c.count));

  // Status breakdown for chart
  const statusBuckets = [
    { label: "Published", value: totalPublished, color: "#059669" },
    { label: "Drafts", value: totalDrafts, color: "#64748B" },
    { label: "In Review", value: totalPendingReview, color: "#D97706" },
    { label: "Scheduled", value: totalScheduled, color: "#2563EB" },
    { label: "Rejected", value: totalRejected, color: "#DC2626" },
    { label: "Archived", value: totalArchived, color: "#334155" },
  ];
  const maxStatusCount = Math.max(1, ...statusBuckets.map((s) => s.value));

  const kpiCards = [
    {
      label: "Total Articles",
      sub: "All newsroom records",
      value: totalArticles,
      icon: FileText,
      tone: "text-[#7A1324] bg-[#7A1324]/10 border-[#7A1324]/20",
      bar: "bg-[#7A1324]",
      to: "/admin-panel/articles",
    },
    {
      label: "Published Articles",
      sub: "Live on publication",
      value: totalPublished,
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50 border-emerald-200",
      bar: "bg-emerald-600",
      to: "/admin-panel/articles?status=published",
    },
    {
      label: "Pending Submissions",
      sub: "Awaiting editorial review",
      value: totalPendingReview,
      icon: Clock,
      tone: "text-amber-700 bg-amber-50 border-amber-200",
      bar: "bg-amber-500",
      to: "/admin-panel/review-center",
    },
    {
      label: "Draft Articles",
      sub: "In writer workspace",
      value: totalDrafts,
      icon: FileText,
      tone: "text-slate-700 bg-slate-100 border-slate-200",
      bar: "bg-slate-500",
      to: "/admin-panel/articles?status=draft",
    },
    {
      label: "Scheduled",
      sub: "Queued for release",
      value: totalScheduled,
      icon: CalendarClock,
      tone: "text-indigo-700 bg-indigo-50 border-indigo-200",
      bar: "bg-indigo-600",
      to: "/admin-panel/calendar",
    },
    {
      label: "Requiring Revisions",
      sub: "Returned to writers",
      value: totalRevisionRequired,
      icon: AlertTriangle,
      tone: "text-orange-700 bg-orange-50 border-orange-200",
      bar: "bg-orange-500",
      to: "/admin-panel/review-center",
    },
    {
      label: "Total Contributors",
      sub: "Registered newsroom staff",
      value: totalContributors,
      icon: Users,
      tone: "text-[#20232A] bg-[#20232A]/10 border-[#20232A]/20",
      bar: "bg-[#20232A]",
      to: "/admin-panel/users",
    },
    {
      label: "Monthly Readership",
      sub: "Views & reader sessions",
      value: (monthlyReadership || totalViews).toLocaleString(),
      icon: TrendingUp,
      tone: "text-sky-700 bg-sky-50 border-sky-200",
      bar: "bg-sky-600",
      to: "/admin-panel/analytics",
    },
    {
      label: "Overdue Assignments",
      sub: overdueAssignmentsCount > 0 ? "Needs follow-up" : "All on schedule",
      value: overdueAssignmentsCount,
      icon: XCircle,
      tone: overdueAssignmentsCount > 0 ? "text-red-700 bg-red-50 border-red-300" : "text-slate-600 bg-slate-50 border-slate-200",
      bar: overdueAssignmentsCount > 0 ? "bg-red-600" : "bg-slate-400",
      to: "/admin-panel/assignments",
    },
    {
      label: "Reader Engagement",
      sub: "Comments & letters",
      value: totalEngagement,
      icon: MessageSquare,
      tone: "text-rose-700 bg-rose-50 border-rose-200",
      bar: "bg-rose-600",
      to: "/admin-panel/comments",
    },
  ];

  const getArticleTitleById = (articleId) => {
    const found = articles.find((a) => a.id === articleId);
    return found ? found.title : `Article #${articleId || "—"}`;
  };

  return (
    <div className="space-y-6">
      {/* Studio Newsroom Header */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Newsroom Desk &bull; Live Overview
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Editorial Dashboard
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Signed in as{" "}
            <span className="font-semibold text-[#1A1A1A] dark:text-neutral-100">
              {profile?.full_name || "Editorial Staff"}
            </span>{" "}
            <span className="inline-block px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider bg-[#7A1324]/10 text-[#7A1324] rounded ml-1">
              {role}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
            className="bg-white dark:bg-[#18181B] hover:bg-neutral-50 dark:hover:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-800 text-[#1A1A1A] dark:text-neutral-200 font-mono text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setStyleGuideOpen(true)}
            className="bg-white dark:bg-[#18181B] hover:bg-neutral-50 dark:hover:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-800 text-[#1A1A1A] dark:text-neutral-200 font-mono text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#7A1324]" />
            Style Guide
          </button>

          {hasPermission(role, "createArticle") && (
            <Link
              to="/admin-panel/articles?action=new"
              className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <PenTool className="w-3.5 h-3.5" />
              + New Article
            </Link>
          )}
        </div>
      </div>

      {/* Migration status notice when upgraded SQL tables are missing */}
      {!loading && !migrationReady && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 leading-relaxed">
            <p className="font-bold text-sm mb-0.5">
              Extended Editorial Schema Not Yet Applied in Supabase
            </p>
            <p>
              Core articles, events, announcements, media, categories, comments,
              and profiles are active. To enable{" "}
              <span className="font-semibold">
                Revision History, Internal Editorial Comments, Approval History,
                Page View Logs, and Homepage CMS Settings
              </span>
              , execute{" "}
              <code className="px-1.5 py-0.5 bg-amber-100 rounded font-mono">
                client/supabase/migrations/001_editorial_cms_upgrade.sql
              </code>{" "}
              in your Supabase SQL Editor.
            </p>
          </div>
        </div>
      )}

      {/* Helpful alert when all existing articles are still drafts */}
      {!loading && articles.length > 0 && totalPublished === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3">
            <FileText className="w-5 h-5 text-[#7A1324] shrink-0 mt-0.5" />
            <div className="text-xs text-[#20232A]">
              <p className="font-bold text-sm">
                All {articles.length} current articles are saved as drafts
              </p>
              <p className="text-[#7A1324] mt-0.5">
                Review and publish approved articles in Article Management so they
                appear in the public published feed.
              </p>
            </div>
          </div>
          <Link
            to="/admin-panel/articles"
            className="shrink-0 self-start sm:self-auto px-3.5 py-2 bg-[#7A1324] text-white text-xs font-bold rounded-lg hover:bg-[#A52A36] transition"
          >
            Review Articles
          </Link>
        </div>
      )}

      {/* Compact Studio KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="group bg-white dark:bg-[#18181B] border border-neutral-200 dark:border-neutral-800 hover:border-[#7A1324] dark:hover:border-[#7A1324] rounded-xl p-4 flex flex-col justify-between transition-colors"
            >
              <div className="flex items-center justify-between mb-3">
                <span
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border ${card.tone}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <ArrowUpRight className="w-4 h-4 text-neutral-300 dark:text-neutral-600 group-hover:text-[#7A1324] transition-colors" />
              </div>
              <div>
                <p className="font-mono text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-100 tracking-tight tabular-nums">
                  {loading ? "—" : card.value}
                </p>
                <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 mt-1">
                  {card.label}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{card.sub}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Quick Bulletin Operational Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Link
          to="/admin-panel/events"
          className="glass-card rounded-xl px-4 py-3.5 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-[#7A1324]/10 text-[#7A1324]">
              <Calendar className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold text-[#20232A]">Campus Events</span>
          </div>
          <span className="text-base font-serif font-black text-[#20232A] tabular-nums">
            {loading ? "—" : eventsCount}
          </span>
        </Link>

        <Link
          to="/admin-panel/announcements"
          className="glass-card rounded-xl px-4 py-3.5 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-amber-500/15 text-amber-700">
              <Megaphone className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold text-[#20232A]">Published Advisories</span>
          </div>
          <span className="text-base font-serif font-black text-[#20232A] tabular-nums">
            {loading ? "—" : announcementsCount}
          </span>
        </Link>

        <Link
          to="/admin-panel/messages"
          className="glass-card rounded-xl px-4 py-3.5 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-emerald-500/15 text-emerald-700">
              <MessageSquare className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold text-[#20232A]">Reader Inquiries</span>
          </div>
          <span className="text-base font-serif font-black text-[#20232A] tabular-nums">
            {loading ? "—" : messagesCount}
          </span>
        </Link>

        <Link
          to="/admin-panel/calendar"
          className="glass-card rounded-xl px-4 py-3.5 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-lg bg-indigo-500/15 text-indigo-700">
              <CalendarClock className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold text-[#20232A]">Publication Calendar</span>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Open &rarr;
          </span>
        </Link>
      </div>

      {/* Publication Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Status Pipeline Chart */}
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                Editorial Pipeline Distribution
              </h2>
              <p className="text-xs text-slate-500">
                Current articles grouped by workflow status
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#7A1324]" />
          </div>

          <div className="space-y-3">
            {statusBuckets.map((item) => {
              const pct = Math.round((item.value / maxStatusCount) * 100);
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {item.label}
                    </span>
                    <span className="font-bold text-slate-900">
                      {item.value}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${item.value === 0 ? 0 : Math.max(4, pct)}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Performance Chart */}
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                Section Output &amp; Readership
              </h2>
              <p className="text-xs text-slate-500">
                Article volume and views by section
              </p>
            </div>
            <Link
              to="/admin-panel/analytics"
              className="text-xs font-bold text-[#7A1324] hover:underline"
            >
              Full Analytics &rarr;
            </Link>
          </div>

          {categoryStats.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No article data available yet.
            </p>
          ) : (
            <div className="space-y-3">
              {categoryStats.slice(0, 6).map((cat) => {
                const widthPct = Math.round((cat.count / maxCatCount) * 100);
                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center justify-between gap-0.5 text-xs">
                      <span className="font-semibold text-slate-700 truncate">
                        {cat.name}
                      </span>
                      <span className="text-slate-600 font-medium shrink-0">
                        <strong className="text-slate-900">{cat.count}</strong>{" "}
                        articles &middot;{" "}
                        <strong className="text-slate-900">
                          {cat.views.toLocaleString()}
                        </strong>{" "}
                        views
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#7A1324] rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(5, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Editorial Articles & Workflow Table */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#20232A]/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-[#20232A] uppercase tracking-wider">
              Editorial Queue &amp; Recent Articles
            </h2>
            <p className="text-xs text-gray-500">
              Full-width overview of pending reviews, scheduled releases, and recent newsroom articles
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
              {pendingQueue.length} awaiting review
            </span>
            <Link
              to="/admin-panel/articles"
              className="text-xs font-bold text-[#7A1324] hover:underline"
            >
              Manage All &rarr;
            </Link>
          </div>
        </div>

        {/* Mobile Cards (<md) */}
        <div className="md:hidden divide-y divide-gray-200">
          {recentSubmitted.length === 0 ? (
            <p className="p-6 text-center text-xs text-gray-500">No articles found.</p>
          ) : (
            recentSubmitted.map((art) => {
              const st = getStatusMeta(art.status || "published");
              return (
                <Link
                  key={`m-dash-${art.id}`}
                  to={`/admin-panel/articles?edit=${art.id}`}
                  className="block p-4 hover:bg-white/60 transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.badge}`}>
                      {st.label}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      {(Number(art.views) || 0).toLocaleString()} views
                    </span>
                  </div>
                  <p className="text-sm font-serif font-bold text-[#20232A] line-clamp-2">{art.title}</p>
                  <p className="text-[11px] text-gray-500 mt-1">
                    {art.category || "News"} &bull; {art.author_name || "Editorial Staff"} &bull;{" "}
                    {formatDate(art.created_at, { short: true })}
                  </p>
                </Link>
              );
            })
          )}
        </div>

        {/* Full-Width Desktop Table (>=md) */}
        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                <th className="py-3 px-5">Headline</th>
                <th className="py-3 px-4">Section</th>
                <th className="py-3 px-4">Author</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Views</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200/70">
              {recentSubmitted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-500">
                    No articles found.
                  </td>
                </tr>
              ) : (
                recentSubmitted.map((art) => {
                  const st = getStatusMeta(art.status || "published");
                  return (
                    <tr key={art.id} className="hover:bg-white/60 transition">
                      <td className="py-3 px-5 font-serif font-bold text-sm text-[#20232A] max-w-md">
                        <span className="line-clamp-1">{art.title}</span>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#7A1324] whitespace-nowrap">
                        {art.category || "News"}
                      </td>
                      <td className="py-3 px-4 text-gray-700 whitespace-nowrap">
                        {art.author_name || "Editorial Staff"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${st.badge}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                        {formatDate(art.scheduled_at || art.created_at, { short: true })}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-[#20232A]">
                        {(Number(art.views) || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <Link
                          to={`/admin-panel/articles?edit=${art.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7A1324]/10 text-[#7A1324] font-bold hover:bg-[#7A1324] hover:text-white transition"
                        >
                          Open &rarr;
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full-Width Secondary Tables: Most Viewed & Scheduled Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#20232A]/10 flex items-center justify-between">
            <h2 className="text-sm font-black text-[#20232A] uppercase tracking-wider">
              Most Viewed Articles
            </h2>
            <Eye className="w-4 h-4 text-[#7A1324]" />
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase text-gray-500">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3">Section</th>
                  <th className="py-2.5 px-4 text-right">Views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70">
                {mostViewed.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-gray-500">
                      No view data recorded yet.
                    </td>
                  </tr>
                ) : (
                  mostViewed.map((art, idx) => (
                    <tr key={art.id} className="hover:bg-white/60 transition">
                      <td className="py-2.5 px-4 font-black text-[#7A1324]">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-[#20232A] max-w-[260px] truncate">
                        <Link to={`/admin-panel/articles?edit=${art.id}`} className="hover:text-[#7A1324]">
                          {art.title}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">{art.category || "News"}</td>
                      <td className="py-2.5 px-4 text-right font-black tabular-nums text-[#20232A]">
                        {(Number(art.views) || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#20232A]/10 flex items-center justify-between">
            <h2 className="text-sm font-black text-[#20232A] uppercase tracking-wider">
              Scheduled Publications
            </h2>
            <CalendarClock className="w-4 h-4 text-[#7A1324]" />
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase text-gray-500">
                  <th className="py-2.5 px-4">Article</th>
                  <th className="py-2.5 px-3">Author</th>
                  <th className="py-2.5 px-4 text-right">Scheduled Release</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70">
                {scheduledList.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-500">
                      No scheduled publications queued.
                    </td>
                  </tr>
                ) : (
                  scheduledList.map((art) => (
                    <tr key={art.id} className="hover:bg-white/60 transition">
                      <td className="py-2.5 px-4 font-bold text-[#20232A] max-w-[260px] truncate">
                        <Link to={`/admin-panel/articles?edit=${art.id}`} className="hover:text-[#7A1324]">
                          {art.title}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                        {art.author_name || "Editorial Staff"}
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-[#7A1324] whitespace-nowrap">
                        {art.scheduled_at ? new Date(art.scheduled_at).toLocaleString() : "Pending"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Row: Latest Reader Comments & Recent Editorial Activity Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#20232A]/10 flex items-center justify-between">
            <h2 className="text-sm font-black text-[#20232A] uppercase tracking-wider">
              Latest Reader Comments
            </h2>
            <Link to="/admin-panel/comments" className="text-xs font-bold text-[#7A1324] hover:underline">
              Moderate &rarr;
            </Link>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase text-gray-500">
                  <th className="py-2.5 px-4">Reader</th>
                  <th className="py-2.5 px-3">Comment</th>
                  <th className="py-2.5 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70">
                {comments.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-500">
                      No reader comments submitted yet.
                    </td>
                  </tr>
                ) : (
                  comments.slice(0, 5).map((c) => (
                    <tr key={c.id} className="hover:bg-white/60 transition">
                      <td className="py-2.5 px-4 font-bold text-[#20232A] whitespace-nowrap">
                        {c.author_name || "Campus Reader"}
                      </td>
                      <td className="py-2.5 px-3 text-gray-700 max-w-[260px]">
                        <p className="truncate">{c.content}</p>
                        <p className="text-[10px] text-[#7A1324] truncate">
                          {getArticleTitleById(c.article_id)}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-right text-gray-500 whitespace-nowrap">
                        {formatDate(c.created_at, { short: true })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#20232A]/10 flex items-center justify-between">
            <h2 className="text-sm font-black text-[#20232A] uppercase tracking-wider">
              Recent Editorial Activity
            </h2>
            <Link to="/admin-panel/activity" className="text-xs font-bold text-[#7A1324] hover:underline">
              Full Log &rarr;
            </Link>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase text-gray-500">
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-3">Staff</th>
                  <th className="py-2.5 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70">
                {activityLogs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-500">
                      No activity logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  activityLogs.slice(0, 6).map((log) => (
                    <tr key={log.id} className="hover:bg-white/60 transition">
                      <td className="py-2.5 px-4 font-medium text-[#20232A] max-w-[280px] truncate">
                        <span className="inline-flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-[#7A1324] shrink-0" />
                          <span className="truncate">{log.action}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                        {log.user_name || "Editorial Staff"}
                      </td>
                      <td className="py-2.5 px-4 text-right text-gray-500 whitespace-nowrap">
                        {formatDate(log.created_at, { short: true })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Editorial Style Guide Modal */}
      <ResponsiveModal
        open={styleGuideOpen}
        onClose={() => setStyleGuideOpen(false)}
        subtitle="The Binary Bulletin"
        title="Campus Journalism & Editorial Style Guide"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <div>
            <h4 className="font-bold text-slate-900 mb-1">
              1. Institutional Naming &amp; Capitalization
            </h4>
            <p>
              Always write <strong>AMA Computer College Lipa Campus</strong>{" "}
              on first reference (may use <strong>AMACC Lipa</strong> on
              subsequent references). Refer to the publication as{" "}
              <strong>The Binary Bulletin</strong>.
            </p>
          </div>
          <div>
            <h4 className="font-bold text-slate-900 mb-1">
              2. Headlines, Leads &amp; Attribution
            </h4>
            <p>
              News headlines should use active voice, present tense, and
              sentence or title case consistently without trailing periods.
              Verify all names, official titles, dates, venues, and quotes
              prior to submitting for editorial review.
            </p>
          </div>
          <div>
            <h4 className="font-bold text-slate-900 mb-1">
              3. Photojournalism &amp; Captions
            </h4>
            <p>
              Every image must include a descriptive caption identifying the
              subject, context, and date, plus an accurate photo credit
              (e.g., <em>Photo by [Name] / The Binary Bulletin</em>).
            </p>
          </div>
          <div>
            <h4 className="font-bold text-slate-900 mb-1">
              4. Editorial Workflow Discipline
            </h4>
            <p>
              Writers save drafts and submit for review. Section/News
              Editors review grammar and facts and may request revisions.
              Only authorized Editors-in-Chief, Managing Editors, News
              Editors, or Super Admins may approve and publish final copy.
            </p>
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
}
