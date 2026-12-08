import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useOutletContext, Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { formatDate } from "../../utils/editorial";
import { exportToCsv } from "../../utils/cmsService";
import {
  AdminPageHeader,
  AdminKpiCard,
  AdminKpiGrid,
  AdminPagination,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import {
  Bell,
  Activity,
  CheckCheck,
  Search,
  Download,
  ExternalLink,
  RefreshCw,
  Clock,
  ShieldAlert,
  FileCheck2,
  Eye,
  X,
  Loader2,
  User,
  Terminal,
} from "lucide-react";

function classifyAction(actionStr = "") {
  const s = actionStr.toLowerCase();
  if (s.includes("delete") || s.includes("purge") || s.includes("remove")) {
    return "DELETE";
  }
  if (
    s.includes("role") ||
    s.includes("auth") ||
    s.includes("login") ||
    s.includes("permission") ||
    s.includes("password")
  ) {
    return "AUTH_ROLE";
  }
  if (
    s.includes("publish") ||
    s.includes("approve") ||
    s.includes("sign") ||
    s.includes("promote")
  ) {
    return "PUBLISH";
  }
  if (s.includes("create") || s.includes("add") || s.includes("log") || s.includes("assign")) {
    return "CREATE";
  }
  return "UPDATE";
}

const ACTION_BADGE_META = {
  PUBLISH: {
    label: "PUBLISH / APPROVE",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
  },
  CREATE: {
    label: "CREATE",
    cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50",
  },
  UPDATE: {
    label: "UPDATE",
    cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/50",
  },
  AUTH_ROLE: {
    label: "AUTH / ROLE",
    cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
  },
  DELETE: {
    label: "DELETE",
    cls: "bg-[#7A1324]/10 text-[#7A1324] border-[#7A1324]/25 dark:bg-[#7A1324]/25 dark:text-rose-300 dark:border-rose-500/30",
  },
};

function formatModuleTarget(entityType) {
  if (!entityType) return "SYSTEM";
  const t = String(entityType).toLowerCase();
  if (t === "article" || t === "articles") return "ARTICLES";
  if (t === "category" || t === "categories") return "SECTIONS";
  if (t === "media") return "MEDIA LIBRARY";
  if (t === "user" || t === "profile" || t === "staff") return "STAFF";
  if (t === "message") return "READER LETTERS";
  return String(entityType).toUpperCase();
}

function formatTimestamp24h(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const datePart = d.toLocaleDateString("en-CA"); // YYYY-MM-DD
  const timePart = d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return `${datePart} ${timePart}`;
}

export default function ActivityCenter() {
  const { refreshNotifications } = useOutletContext() || {};
  const [tab, setTab] = useState("logs"); // logs | notifications
  const [notifications, setNotifications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [kpiFilter, setKpiFilter] = useState("ALL"); // ALL | TODAY | PUBLISH | SECURITY
  const [actionFilter, setActionFilter] = useState("ALL"); // ALL | CREATE | UPDATE | PUBLISH | DELETE | AUTH_ROLE
  const [staffFilter, setStaffFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL"); // ALL | TODAY | 7D | 30D
  const [searchQuery, setSearchQuery] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Inspector Drawer
  const [inspectedLog, setInspectedLog] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [notifRes, logRes] = await Promise.all([
        supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("activity_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),
      ]);
      setNotifications(notifRes.data || []);
      setLogs(logRes.data || []);
    } catch (err) {
      console.error("ActivityCenter load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markRead = async (id) => {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    refreshNotifications?.();
  };

  const markAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    refreshNotifications?.();
  };

  // Unique staff actors for dropdown
  const staffOptions = useMemo(() => {
    const names = new Set();
    logs.forEach((l) => {
      if (l.user_name) names.add(l.user_name);
    });
    return Array.from(names).sort();
  }, [logs]);

  // KPI computations
  const kpiStats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    const total = logs.length;
    const today = logs.filter(
      (l) => new Date(l.created_at).getTime() >= startOfToday
    ).length;
    const publishes = logs.filter(
      (l) => classifyAction(l.action) === "PUBLISH"
    ).length;
    const security = logs.filter((l) => {
      const cat = classifyAction(l.action);
      return cat === "DELETE" || cat === "AUTH_ROLE";
    }).length;

    return { total, today, publishes, security };
  }, [logs]);

  // Filtered audit logs
  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    return logs.filter((l) => {
      const kind = classifyAction(l.action);
      const createdMs = new Date(l.created_at).getTime();

      // KPI filter
      if (kpiFilter === "TODAY" && createdMs < startOfToday) return false;
      if (kpiFilter === "PUBLISH" && kind !== "PUBLISH") return false;
      if (
        kpiFilter === "SECURITY" &&
        kind !== "DELETE" &&
        kind !== "AUTH_ROLE"
      )
        return false;

      // Action pill filter
      if (actionFilter !== "ALL" && kind !== actionFilter) return false;

      // Staff filter
      if (staffFilter !== "ALL" && (l.user_name || "") !== staffFilter) {
        return false;
      }

      // Date range filter
      if (dateFilter === "TODAY" && createdMs < startOfToday) return false;
      if (
        dateFilter === "7D" &&
        createdMs < now.getTime() - 7 * 24 * 60 * 60 * 1000
      )
        return false;
      if (
        dateFilter === "30D" &&
        createdMs < now.getTime() - 30 * 24 * 60 * 60 * 1000
      )
        return false;

      // Keyword search
      if (q) {
        const hay = `${l.action || ""} ${l.user_name || ""} ${
          l.user_role || ""
        } ${l.entity_type || ""} ${l.entity_id || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [logs, kpiFilter, actionFilter, staffFilter, dateFilter, searchQuery]);

  // Reset to page 1 when filters/search/pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [kpiFilter, actionFilter, staffFilter, dateFilter, searchQuery, pageSize]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  const filteredNotifs = useMemo(() => {
    if (!searchQuery.trim()) return notifications;
    const q = searchQuery.toLowerCase();
    return notifications.filter((n) =>
      `${n.title || ""} ${n.message || ""}`.toLowerCase().includes(q)
    );
  }, [notifications, searchQuery]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Standardized Top Page Header */}
      <AdminPageHeader
        section="ENGAGEMENT & STANDARDS • SYSTEM AUDIT TRAIL"
        title="ACTIVITY LOGS"
        subtitle="Monitor editorial actions, publishing sign-offs, role updates, and asset deletions across the newsroom."
        actions={
          <>
            <button
              type="button"
              onClick={() => exportToCsv("activity-audit-log.csv", filteredLogs)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <Download size={14} />
              EXPORT CSV
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              REFRESH LOGS
            </button>
          </>
        }
      />

      {/* 4-Card Glassmorphic KPI Strip */}
      <AdminKpiGrid columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          index={0}
          label="TOTAL LOGGED EVENTS"
          value={kpiStats.total}
          sub="Recorded audit entries"
          icon={Activity}
          active={kpiFilter === "ALL"}
          onClick={() => {
            setTab("logs");
            setKpiFilter("ALL");
          }}
        />
        <AdminKpiCard
          index={1}
          label="ACTIONS TODAY"
          value={kpiStats.today}
          sub="Since midnight local time"
          icon={Clock}
          active={kpiFilter === "TODAY"}
          onClick={() => {
            setTab("logs");
            setKpiFilter("TODAY");
          }}
        />
        <AdminKpiCard
          index={2}
          label="PUBLISHES & SIGN-OFFS"
          value={kpiStats.publishes}
          sub="Approvals & promotions"
          icon={FileCheck2}
          active={kpiFilter === "PUBLISH"}
          onClick={() => {
            setTab("logs");
            setKpiFilter("PUBLISH");
          }}
        />
        <AdminKpiCard
          index={3}
          label="DELETIONS & SECURITY"
          value={kpiStats.security}
          sub="Purges, auth & role edits"
          icon={ShieldAlert}
          highlight={kpiStats.security > 0}
          active={kpiFilter === "SECURITY"}
          onClick={() => {
            setTab("logs");
            setKpiFilter("SECURITY");
          }}
        />
      </AdminKpiGrid>

      {/* View Switcher & Frosted Filter / Search Toolbar */}
      <div className="backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl px-4 py-3 space-y-3 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Action Type Pills (or Notifications toggle) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "ALL", label: "ALL" },
              { id: "CREATE", label: "CREATE" },
              { id: "UPDATE", label: "UPDATE" },
              { id: "PUBLISH", label: "PUBLISH / APPROVE" },
              { id: "DELETE", label: "DELETE" },
              { id: "AUTH_ROLE", label: "AUTH / ROLE" },
            ].map((pill) => {
              const active = tab === "logs" && actionFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setTab("logs");
                    setActionFilter(pill.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider transition-all ${
                    active
                      ? "bg-[#7A1324] text-white shadow-sm"
                      : "bg-slate-100/80 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-300 hover:bg-slate-200/80 dark:hover:bg-neutral-700"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setTab(tab === "notifications" ? "logs" : "notifications")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider border transition-all ${
                tab === "notifications"
                  ? "bg-[#7A1324] text-white border-[#7A1324]"
                  : "bg-white dark:bg-neutral-900 border-[#E2E8F0] dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-[#7A1324]/50"
              }`}
            >
              <Bell size={12} />
              ALERTS ({unreadNotifCount})
            </button>
          </div>

          {/* Staff Dropdown + Date Range + Search */}
          <div className="flex flex-wrap items-center gap-2">
            {tab === "logs" && (
              <>
                <select
                  value={staffFilter}
                  onChange={(e) => setStaffFilter(e.target.value)}
                  aria-label="Filter by staff member"
                  className="px-3 py-2 text-xs font-mono uppercase tracking-wider bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-700 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
                >
                  <option value="ALL">ALL STAFF</option>
                  {staffOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Filter by date range"
                  className="px-3 py-2 text-xs font-mono uppercase tracking-wider bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-700 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
                >
                  <option value="ALL">ALL TIME</option>
                  <option value="TODAY">TODAY</option>
                  <option value="7D">LAST 7 DAYS</option>
                  <option value="30D">LAST 30 DAYS</option>
                </select>
              </>
            )}

            <div className="relative w-full sm:w-64">
              <Search
                size={14}
                className="text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search actor, target, or details..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1324]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#7A1324]" />
          <span className="font-mono text-[11px] uppercase tracking-widest text-neutral-400">
            Loading audit trail...
          </span>
        </div>
      ) : tab === "notifications" ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between bg-slate-50/70 dark:bg-neutral-900/50">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-neutral-500">
              NEWSROOM ALERTS ({filteredNotifs.length})
            </span>
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              <CheckCheck size={13} />
              MARK ALL READ
            </button>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-neutral-800">
            {filteredNotifs.length === 0 ? (
              <div className="p-12 text-center text-xs text-neutral-400 font-serif italic">
                No notifications found.
              </div>
            ) : (
              filteredNotifs.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 flex items-start justify-between gap-4 ${
                    !n.is_read ? "bg-[#7A1324]/5 dark:bg-[#7A1324]/15" : ""
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-[#7A1324]" />
                      )}
                      <p className="text-xs font-bold text-neutral-900 dark:text-white">
                        {n.title}
                      </p>
                      <span className="font-mono text-[10px] text-neutral-400">
                        {formatDate(n.created_at, { short: true })}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {n.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {n.link && (
                      <Link
                        to={n.link}
                        className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[#7A1324] dark:text-rose-400 hover:underline"
                      >
                        Open <ExternalLink size={11} />
                      </Link>
                    )}
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        className="font-mono text-[10px] font-bold uppercase text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
          {filteredLogs.length === 0 ? (
            <div className="p-14 text-center space-y-2">
              <Activity className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700" />
              <p className="font-serif text-lg font-bold text-neutral-800 dark:text-neutral-200">
                No audit events match your filters
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Try clearing the search query or selecting ALL TIME.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Audit Cards (<md) */}
              <div className="md:hidden divide-y divide-[#E2E8F0] dark:divide-neutral-800">
                {paginatedLogs.map((l) => {
                  const kind = classifyAction(l.action);
                  const badge = ACTION_BADGE_META[kind] || ACTION_BADGE_META.UPDATE;
                  return (
                    <div
                      key={`m-${l.id}`}
                      onClick={() => setInspectedLog(l)}
                      className="p-4 space-y-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-neutral-800/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[9px] font-bold uppercase ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                          {formatTimestamp24h(l.created_at)}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 leading-snug">
                        {l.action}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-neutral-500">
                        <span>
                          {l.user_name || "Editorial Staff"} •{" "}
                          {l.user_role || "Staff"}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-[#7A1324] dark:text-rose-400">
                          INSPECT →
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Audit Table (>=md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <th className="py-3 px-4">TIMESTAMP</th>
                      <th className="py-3 px-4">ACTOR &amp; ROLE</th>
                      <th className="py-3 px-4">ACTION</th>
                      <th className="py-3 px-4">MODULE / TARGET</th>
                      <th className="py-3 px-4">SUMMARY</th>
                      <th className="py-3 px-4 text-right">INSPECT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-neutral-800 text-xs">
                    {paginatedLogs.map((l) => {
                      const kind = classifyAction(l.action);
                      const badge =
                        ACTION_BADGE_META[kind] || ACTION_BADGE_META.UPDATE;
                      const actorName = l.user_name || "Editorial Staff";
                      const initial = actorName.charAt(0).toUpperCase();

                      return (
                        <tr
                          key={l.id}
                          onClick={() => setInspectedLog(l)}
                          className="hover:bg-slate-50/80 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer group"
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums whitespace-nowrap">
                            {formatTimestamp24h(l.created_at)}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 font-mono text-[10px] font-bold text-[#7A1324] dark:text-rose-400 flex items-center justify-center shrink-0">
                                {initial}
                              </span>
                              <div>
                                <p className="font-semibold text-neutral-900 dark:text-neutral-100 leading-tight">
                                  {actorName}
                                </p>
                                <span className="inline-block font-mono text-[9px] uppercase tracking-wider text-neutral-400">
                                  {l.user_role || "Staff"}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded border font-mono text-[9px] font-bold uppercase tracking-wider ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                              {formatModuleTarget(l.entity_type)}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-neutral-700 dark:text-neutral-200 max-w-md truncate">
                            {l.action}
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedLog(l);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 group-hover:border-[#7A1324]/50 group-hover:text-[#7A1324] transition-colors"
                            >
                              <Eye size={12} />
                              INSPECT
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Reusable Pagination Footer */}
          <AdminPagination
            currentPage={currentPage}
            totalItems={filteredLogs.length}
            pageSize={pageSize}
            pageSizeOptions={[10, 15, 25, 50]}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="RECORDS"
          />
        </div>
      )}

      {/* Centered Log Detail Modal */}
      {inspectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
          onClick={() => setInspectedLog(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200"
          >
            <div className="shrink-0 px-6 py-4 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between gap-4 bg-white dark:bg-[#18181B]">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                  AUDIT RECORD INSPECTOR
                </p>
                <h2 className="font-serif text-xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-0.5">
                  Event #{inspectedLog.id}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedLog(null)}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Summary Box */}
              <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-neutral-900/70 border border-[#E5E2DC] dark:border-neutral-800 space-y-2">
                <span
                  className={`inline-flex px-2 py-0.5 rounded border font-mono text-[9px] font-bold uppercase tracking-wider ${
                    (
                      ACTION_BADGE_META[classifyAction(inspectedLog.action)] ||
                      ACTION_BADGE_META.UPDATE
                    ).cls
                  }`}
                >
                  {
                    (
                      ACTION_BADGE_META[classifyAction(inspectedLog.action)] ||
                      ACTION_BADGE_META.UPDATE
                    ).label
                  }
                </span>
                <p className="font-serif text-lg font-bold text-neutral-900 dark:text-white leading-snug">
                  {inspectedLog.action}
                </p>
                <p className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {formatTimestamp24h(inspectedLog.created_at)}
                </p>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-neutral-900/50 border border-[#E2E8F0] dark:border-neutral-800">
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider text-neutral-400">
                    <User size={11} /> ACTOR
                  </span>
                  <p className="text-xs font-bold text-neutral-900 dark:text-white mt-1">
                    {inspectedLog.user_name || "Editorial Staff"}
                  </p>
                  <p className="font-mono text-[10px] text-neutral-500">
                    {inspectedLog.user_role || "Staff"}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-neutral-900/50 border border-[#E2E8F0] dark:border-neutral-800">
                  <span className="block font-mono text-[9px] font-bold uppercase tracking-wider text-neutral-400">
                    MODULE / TARGET ID
                  </span>
                  <p className="font-mono text-xs font-bold text-neutral-900 dark:text-white mt-1">
                    {formatModuleTarget(inspectedLog.entity_type)}
                  </p>
                  <p className="font-mono text-[10px] text-neutral-500 truncate">
                    ID: {inspectedLog.entity_id ?? "N/A"}
                  </p>
                </div>
              </div>

              {/* Raw Payload Inspector */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <Terminal size={12} className="text-[#7A1324]" />
                  RAW AUDIT PAYLOAD (JSON)
                </div>
                <pre className="p-4 rounded-xl bg-[#0F0F11] text-emerald-300 border border-neutral-800 font-mono text-[11px] leading-relaxed overflow-x-auto">
                  {JSON.stringify(inspectedLog, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
