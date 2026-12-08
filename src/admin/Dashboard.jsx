import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "../lib/supabase";
import { formatDate } from "../utils/editorial";
import {
  getStatusMeta,
  hasPermission,
  normalizeRole,
} from "../utils/rbac";
import { checkTableExists } from "../utils/cmsService";
import ResponsiveModal from "../components/ResponsiveModal";
import { AdminKpiGrid } from "./components/AdminUI";
import EditorialAnalyticsSuite from "./components/EditorialAnalyticsSuite";
import {
  FileText,
  Clock,
  CheckCircle2,
  CalendarClock,
  Eye,
  MessageSquare,
  BookOpen,
  AlertTriangle,
  RefreshCw,
  Activity,
  PenTool,
  Calendar,
  Megaphone,
  ClipboardList,
  Image as ImageIcon,
  Video,
} from "lucide-react";

export default function Dashboard() {
  const outlet = useOutletContext() || {};
  const { role = "Staff Writer", profile, user } = outlet;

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
  const [mediaTotalCount, setMediaTotalCount] = useState(0);
  const [videosCount, setVideosCount] = useState(0);
  const [activeAssignmentsCount, setActiveAssignmentsCount] = useState(0);
  const [overdueAssignmentsCount, setOverdueAssignmentsCount] = useState(0);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [
        artRes,
        profRes,
        commRes,
        actRes,
        evRes,
        annRes,
        msgRes,
        medRes,
        galRes,
        vidRes,
        hasSiteSettings,
        hasRevisions,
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
        supabase.from("media").select("*", { count: "exact", head: true }),
        supabase.from("gallery").select("*", { count: "exact", head: true }),
        supabase.from("videos").select("*", { count: "exact", head: true }),
        checkTableExists("site_settings"),
        checkTableExists("article_revisions"),
        checkTableExists("editorial_assignments"),
      ]);

      if (hasAssignments) {
        const { data: assignRows } = await supabase
          .from("editorial_assignments")
          .select("deadline, status");
        const now = new Date();
        const activeCount = (assignRows || []).filter(
          (a) => !["completed", "cancelled"].includes(a.status)
        ).length;
        const overdue = (assignRows || []).filter(
          (a) =>
            !["completed", "cancelled", "submitted"].includes(a.status) &&
            a.deadline &&
            new Date(a.deadline) < now
        ).length;
        setActiveAssignmentsCount(activeCount);
        setOverdueAssignmentsCount(overdue);
      }

      setArticles(artRes.data || []);
      setProfiles(profRes.data || []);
      setComments(commRes.data || []);
      setActivityLogs(actRes.data || []);
      setEventsCount(evRes.count || 0);
      setAnnouncementsCount(annRes.count || 0);
      setMessagesCount(msgRes.count || 0);
      setMediaTotalCount((medRes.count || 0) + (galRes.count || 0));
      setVideosCount(vidRes.count || 0);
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

  const totalContributors = profiles.length;
  const isWriterRole = normalizeRole(role) === "Staff Writer";
  const writerPublishedCount = articles.filter(
    (a) =>
      (a.status || "published") === "published" &&
      (!user?.id || a.author_id === user.id)
  ).length;
  const totalEngagement = comments.length + messagesCount;

  const kpiCards = [
    // Row 1 — Editorial & Publishing Pipeline
    {
      label: isWriterRole ? "MY PUBLISHED" : "PUBLISHED ARTICLES",
      sub: "Live on site",
      value: isWriterRole ? writerPublishedCount : totalPublished,
      icon: CheckCircle2,
      to: "/admin-panel/articles?status=published",
    },
    {
      label: "IN REVIEW",
      sub: "Pending review",
      value: totalPendingReview,
      icon: Clock,
      to: "/admin-panel/review-center",
    },
    {
      label: "NEEDS REVISION",
      sub: "Returned drafts",
      value: totalRevisionRequired,
      icon: AlertTriangle,
      to: "/admin-panel/review-center",
    },
    {
      label: "ACTIVE DRAFTS",
      sub: "Work in progress",
      value: totalDrafts,
      icon: FileText,
      to: "/admin-panel/articles?status=draft",
    },
    {
      label: "ASSIGNMENTS",
      sub: overdueAssignmentsCount > 0 ? `${overdueAssignmentsCount} overdue` : "Active pitches",
      value: activeAssignmentsCount,
      icon: ClipboardList,
      to: "/admin-panel/assignments",
    },
    // Row 2 — Campus Operations, Media & Engagement
    {
      label: "UPCOMING EVENTS",
      sub: "Campus calendar",
      value: eventsCount,
      icon: Calendar,
      to: "/admin-panel/events",
    },
    {
      label: "ACTIVE NOTICES",
      sub: "Official bulletins",
      value: announcementsCount,
      icon: Megaphone,
      to: "/admin-panel/announcements",
    },
    {
      label: "GALLERY & MEDIA",
      sub: "Visual assets",
      value: mediaTotalCount,
      icon: ImageIcon,
      to: "/admin-panel/media",
    },
    {
      label: "THE BINARY ISSUES",
      sub: "Video & digital",
      value: videosCount,
      icon: Video,
      to: "/admin-panel/adminthebinar",
    },
    {
      label: "PENDING MODERATION",
      sub: `${totalContributors} staff`,
      value: totalEngagement,
      icon: MessageSquare,
      to: "/admin-panel/comments",
    },
  ];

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

  const getArticleTitleById = (articleId) => {
    const found = articles.find((a) => a.id === articleId);
    return found ? found.title : `Article #${articleId || "—"}`;
  };

  // Section Beat Coverage readiness across active beats
  const beatCoverage = useMemo(() => {
    const map = {};
    articles.forEach((a) => {
      const sec = (a.category || "Campus News").trim();
      if (!map[sec]) map[sec] = { name: sec, published: 0, drafts: 0, total: 0 };
      map[sec].total += 1;
      if ((a.status || "published") === "published") map[sec].published += 1;
      else map[sec].drafts += 1;
    });
    return Object.values(map)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [articles]);

  const pipelineStages = [
    {
      label: "ASSIGNED",
      count: activeAssignmentsCount,
      sub: overdueAssignmentsCount > 0 ? `${overdueAssignmentsCount} overdue` : "Active beats",
      to: "/admin-panel/assignments",
    },
    {
      label: "DRAFTING",
      count: totalDrafts,
      sub: "In progress",
      to: "/admin-panel/articles?status=draft",
    },
    {
      label: "IN REVIEW",
      count: totalPendingReview,
      sub: "Copy & fact check",
      to: "/admin-panel/review-center",
    },
    {
      label: "PUBLISHED",
      count: totalPublished,
      sub: "Live on site",
      to: "/admin-panel/articles?status=published",
    },
  ];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.28 } },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      {/* Live Newsroom Pulse Ticker */}
      <motion.div
        variants={itemVariants}
        className="backdrop-blur-md bg-[#FAF9F6]/90 dark:bg-[#141416]/90 border border-[#E5E2DC] dark:border-neutral-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] font-bold uppercase tracking-wider"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-neutral-700 dark:text-neutral-300">
          <span className="inline-flex items-center gap-1.5 text-[#7A1324] dark:text-rose-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            PRESS-ROOM PULSE
          </span>
          <span>&bull;</span>
          <span>{totalPublished} PUBLISHED</span>
          <span>&bull;</span>
          <span>{totalPendingReview} IN REVIEW</span>
          <span>&bull;</span>
          <span>{activeAssignmentsCount} ACTIVE ASSIGNMENTS</span>
          {overdueAssignmentsCount > 0 && (
            <>
              <span>&bull;</span>
              <span className="text-red-600 dark:text-red-400">
                {overdueAssignmentsCount} OVERDUE
              </span>
            </>
          )}
        </div>
        <span className="text-neutral-400">
          PRESS CTRL+K FOR COMMAND PALETTE
        </span>
      </motion.div>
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

      {/* 5x2 (10-Card) Newsroom KPI Matrix */}
      <AdminKpiGrid
        loading={loading}
        columnsClass="grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4"
        items={kpiCards.map((card) => {
          const Icon = card.icon;
          return {
            label: card.label,
            value: card.value,
            sub: card.sub,
            to: card.to,
            actionLabel: "VIEW →",
            icon: <Icon className="w-4 h-4" />,
          };
        })}
      />

      {/* Interactive Editorial & Audience Analytics Suite */}
      <EditorialAnalyticsSuite
        articles={articles}
        commentsCount={comments.length}
        messagesCount={messagesCount}
        eventsCount={eventsCount}
        videosCount={videosCount}
      />

      {/* 4-Stage Editorial Pipeline & Section Beat Coverage */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        {/* 4-Stage Editorial Pipeline */}
        <div className="lg:col-span-7 backdrop-blur-md bg-white/80 dark:bg-[#18181B]/80 border border-[#E2E8F0] dark:border-neutral-800 hover:border-[#7A1324]/40 transition-colors rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#7A1324]">
                NEWSROOM WORKFLOW
              </p>
              <h2 className="font-serif text-lg font-bold uppercase tracking-tight text-neutral-900 dark:text-white">
                4-Stage Editorial Pipeline
              </h2>
            </div>
            <Link
              to="/admin-panel/review-center"
              className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] hover:underline"
            >
              OPEN REVIEW CENTER →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {pipelineStages.map((st, idx) => (
              <Link
                key={st.label}
                to={st.to}
                className="group p-3.5 rounded-xl bg-slate-50/90 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 hover:border-[#7A1324] transition-all"
              >
                <div className="flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-wider text-neutral-400">
                  <span>0{idx + 1}</span>
                  <span className="text-[#7A1324] opacity-0 group-hover:opacity-100 transition-opacity">
                    →
                  </span>
                </div>
                <p className="font-serif text-2xl font-bold text-neutral-900 dark:text-white mt-1 tabular-nums">
                  {st.count}
                </p>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 mt-0.5">
                  {st.label}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {st.sub}
                </p>
              </Link>
            ))}
          </div>
        </div>

        {/* Section Beat Coverage Card */}
        <div className="lg:col-span-5 backdrop-blur-md bg-white/80 dark:bg-[#18181B]/80 border border-[#E2E8F0] dark:border-neutral-800 hover:border-[#7A1324]/40 transition-colors rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#7A1324]">
                SECTION READINESS
              </p>
              <h2 className="font-serif text-lg font-bold uppercase tracking-tight text-neutral-900 dark:text-white">
                Beat Coverage
              </h2>
            </div>
            <Link
              to="/admin-panel/categories"
              className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] hover:underline"
            >
              SECTIONS →
            </Link>
          </div>

          <div className="space-y-3">
            {beatCoverage.length === 0 ? (
              <p className="text-xs text-neutral-400 italic">
                No section coverage recorded yet.
              </p>
            ) : (
              beatCoverage.map((b) => {
                const pct =
                  b.total > 0 ? Math.round((b.published / b.total) * 100) : 0;
                return (
                  <div key={b.name} className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                      <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate">
                        {b.name}
                      </span>
                      <span className="text-neutral-500 tabular-nums">
                        {b.published} PUB • {b.drafts} DRAFT
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full bg-[#7A1324] rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </motion.div>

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
    </motion.div>
  );
}
