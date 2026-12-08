import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { EDITORIAL_SECTIONS } from "../../utils/editorial";
import { hasPermission } from "../../utils/rbac";
import { checkTableExists, logActivity } from "../../utils/cmsService";
import ResponsiveModal from "../../components/ResponsiveModal";
import {
  AdminPageHeader,
  AdminKpiCard,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Edit3,
  Calendar as CalendarIcon,
  Clock,
  AlertTriangle,
  FileText,
  ExternalLink,
} from "lucide-react";

const EMPTY_ENTRY = {
  id: null,
  title: "",
  entry_type: "article_schedule",
  scheduled_date: new Date().toISOString().slice(0, 10),
  scheduled_time: "08:00",
  section: "Campus News",
  lead_name: "",
  notes: "",
  status: "planned",
};

const LAYER_FILTERS = [
  { id: "all", label: "All Items", dot: "bg-neutral-500" },
  { id: "article", label: "Articles", dot: "bg-[#7A1324]" },
  { id: "deadline", label: "Deadlines", dot: "bg-[#D97706]" },
  { id: "event", label: "Events", dot: "bg-[#059669]" },
  { id: "announcement", label: "Announcements", dot: "bg-[#2563EB]" },
];

const LAYER_STYLES = {
  article: {
    dot: "bg-[#7A1324]",
    chip: "bg-[#7A1324]/10 text-[#7A1324] border-[#7A1324]/25 dark:bg-[#7A1324]/25 dark:text-[#E06C75]",
    label: "Article",
  },
  deadline: {
    dot: "bg-[#D97706]",
    chip: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    label: "Deadline",
  },
  event: {
    dot: "bg-[#059669]",
    chip: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    label: "Event",
  },
  announcement: {
    dot: "bg-[#2563EB]",
    chip: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    label: "Notice",
  },
};

export default function PublicationCalendar() {
  const { profile, role = "Staff Writer" } = useOutletContext() || {};
  const navigate = useNavigate();
  const canManage = hasPermission(role, "manageCalendar");

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? "agenda" : "monthly"
  );
  const [layerFilter, setLayerFilter] = useState("all"); // all | article | deadline | event | announcement | overdue
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);

  const [calendarEntries, setCalendarEntries] = useState([]);
  const [scheduledArticles, setScheduledArticles] = useState([]);
  const [events, setEvents] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [announcements, setAnnouncements] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_ENTRY);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hasCal, hasAssign] = await Promise.all([
        checkTableExists("publication_calendar"),
        checkTableExists("editorial_assignments"),
      ]);
      setTableReady(hasCal);

      const [calRes, artRes, evtRes, assRes, annRes] = await Promise.all([
        hasCal
          ? supabase
              .from("publication_calendar")
              .select("*")
              .order("scheduled_date", { ascending: true })
          : Promise.resolve({ data: [] }),
        supabase
          .from("articles")
          .select("id, title, category, status, scheduled_at, published_at, author_name")
          .in("status", ["scheduled", "published"])
          .order("scheduled_at", { ascending: true }),
        supabase
          .from("events")
          .select("id, title, event_date, location")
          .order("event_date", { ascending: true }),
        hasAssign
          ? supabase
              .from("editorial_assignments")
              .select("id, title, section, deadline, writer_name, status")
          : Promise.resolve({ data: [] }),
        supabase
          .from("announcements")
          .select("id, title, created_at")
          .order("created_at", { ascending: false }),
      ]);

      setCalendarEntries(calRes.data || []);
      setScheduledArticles(artRes.data || []);
      setEvents(evtRes.data || []);
      setAssignments(assRes.data || []);
      setAnnouncements(annRes.data || []);
    } catch (err) {
      console.error("Calendar load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Unified timeline items across all newsroom tables
  const unifiedItems = useMemo(() => {
    const items = [];
    const now = new Date();

    calendarEntries.forEach((c) => {
      const layer =
        c.entry_type === "deadline"
          ? "deadline"
          : c.entry_type === "event_coverage"
            ? "event"
            : "article";
      items.push({
        id: `cal-${c.id}`,
        rawId: c.id,
        editable: true,
        raw: c,
        date: c.scheduled_date,
        title: c.title,
        layer,
        section: c.section,
        meta: c.lead_name || c.status,
        status: c.status || "planned",
      });
    });

    scheduledArticles.forEach((a) => {
      const d = (a.scheduled_at || a.published_at || "").slice(0, 10);
      if (!d) return;
      items.push({
        id: `art-${a.id}`,
        date: d,
        title: a.title,
        layer: "article",
        section: a.category || "News",
        meta: a.author_name || "Editorial Desk",
        status: a.status,
        to: `/admin-panel/articles?edit=${a.id}`,
      });
    });

    events.forEach((ev) => {
      if (!ev.event_date) return;
      items.push({
        id: `evt-${ev.id}`,
        date: ev.event_date.slice(0, 10),
        title: ev.title,
        layer: "event",
        section: "Events",
        meta: ev.location || "Campus TBA",
        status: "event",
        to: `/admin-panel/events`,
      });
    });

    assignments.forEach((as) => {
      if (!as.deadline) return;
      const isOverdue =
        !["completed", "cancelled", "submitted"].includes(as.status) &&
        new Date(as.deadline) < now;
      items.push({
        id: `asg-${as.id}`,
        date: as.deadline.slice(0, 10),
        title: as.title,
        layer: "deadline",
        section: as.section || "Assignment",
        meta: as.writer_name || "Unassigned",
        status: isOverdue ? "overdue" : as.status || "assigned",
        isOverdue,
        to: `/admin-panel/assignments`,
      });
    });

    announcements.forEach((ann) => {
      if (!ann.created_at) return;
      items.push({
        id: `ann-${ann.id}`,
        date: ann.created_at.slice(0, 10),
        title: ann.title,
        layer: "announcement",
        section: "Advisory",
        meta: "Official Bulletin",
        status: "published",
        to: `/admin-panel/announcements`,
      });
    });

    return items;
  }, [calendarEntries, scheduledArticles, events, assignments, announcements]);

  const currentMonthPrefix = useMemo(() => {
    const y = cursorDate.getFullYear();
    const m = String(cursorDate.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }, [cursorDate]);

  const kpiStats = useMemo(() => {
    const inMonth = unifiedItems.filter((i) => i.date?.startsWith(currentMonthPrefix));
    return {
      scheduledThisMonth: inMonth.length,
      deadlines: unifiedItems.filter((i) => i.layer === "deadline").length,
      events: unifiedItems.filter((i) => i.layer === "event").length,
      overdue: unifiedItems.filter((i) => i.isOverdue).length,
    };
  }, [unifiedItems, currentMonthPrefix]);

  const filteredItems = useMemo(() => {
    if (layerFilter === "all") return unifiedItems;
    if (layerFilter === "overdue") return unifiedItems.filter((i) => i.isOverdue);
    return unifiedItems.filter((i) => i.layer === layerFilter);
  }, [unifiedItems, layerFilter]);

  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthLastDay = new Date(year, month, 0).getDate();

    const cells = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, d);
      cells.push({
        day: d,
        iso: prevDate.toISOString().slice(0, 10),
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, iso, inMonth: true });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= trailing; d++) {
      const nextDate = new Date(year, month + 1, d);
      cells.push({
        day: d,
        iso: nextDate.toISOString().slice(0, 10),
        inMonth: false,
      });
    }
    return cells;
  }, [cursorDate]);

  const monthAgendaItems = useMemo(
    () =>
      filteredItems
        .filter((i) => i.date?.startsWith(currentMonthPrefix))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [filteredItems, currentMonthPrefix]
  );

  const selectedDayItems = useMemo(
    () => filteredItems.filter((i) => i.date === selectedDateIso),
    [filteredItems, selectedDateIso]
  );

  const jumpToToday = () => {
    const now = new Date();
    setCursorDate(now);
    setSelectedDateIso(now.toISOString().slice(0, 10));
  };

  const shiftMonth = (dir) => {
    const next = new Date(cursorDate);
    next.setMonth(next.getMonth() + dir);
    setCursorDate(next);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canManage || !tableReady) return;
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        entry_type: form.entry_type,
        scheduled_date: form.scheduled_date,
        scheduled_time: form.scheduled_time || null,
        section: form.section,
        lead_name: form.lead_name.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status,
      };
      if (form.id) {
        const { error } = await supabase
          .from("publication_calendar")
          .update(payload)
          .eq("id", form.id);
        if (error) throw error;
        showToast("success", "Calendar entry updated.");
      } else {
        payload.created_by = profile?.id || null;
        const { error } = await supabase
          .from("publication_calendar")
          .insert([payload]);
        if (error) throw error;
        await logActivity({
          action: "Scheduled Publication Calendar",
          userId: profile?.id,
          userName: profile?.full_name,
          userRole: role,
          entityType: "calendar",
          details: `${payload.title} (${payload.scheduled_date})`,
        });
        showToast("success", "Calendar entry added.");
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast("error", err.message || "Failed to save calendar entry.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!canManage || !window.confirm("Remove this calendar entry?")) return;
    const { error } = await supabase
      .from("publication_calendar")
      .delete()
      .eq("id", id);
    if (error) showToast("error", error.message);
    else {
      showToast("success", "Entry removed.");
      loadData();
    }
  };

  const selectedDateLabel = useMemo(() => {
    const [y, m, d] = selectedDateIso.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, [selectedDateIso]);

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-between ${
            toast.type === "error"
              ? "bg-red-50 border-[#7A1324] text-[#7A1324]"
              : "bg-emerald-50 border-emerald-700 text-emerald-900"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. STANDARDIZED TOP HEADER */}
      <AdminPageHeader
        section="EDITORIAL • PRODUCTION SCHEDULE"
        title="Editorial Calendar"
        subtitle="Coordinate publication schedules, assignment deadlines, campus events, and official advisories across the newsroom."
        actions={
          <>
            <button
              type="button"
              onClick={jumpToToday}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              Today
            </button>
            {canManage && tableReady && (
              <button
                type="button"
                onClick={() => {
                  setForm({ ...EMPTY_ENTRY, scheduled_date: selectedDateIso });
                  setModalOpen(true);
                }}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                <Plus size={15} /> + Schedule Item
              </button>
            )}
          </>
        }
      />

      {/* INTERACTIVE 4-CARD GLASSMORPHIC KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Scheduled This Month",
            value: kpiStats.scheduledThisMonth,
            sub: cursorDate.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
            icon: <CalendarIcon size={16} />,
            active: layerFilter === "all",
            onClick: () => setLayerFilter("all"),
          },
          {
            label: "Story Deadlines",
            value: kpiStats.deadlines,
            sub: "Assignment due dates",
            icon: <Clock size={16} />,
            active: layerFilter === "deadline",
            onClick: () =>
              setLayerFilter((prev) => (prev === "deadline" ? "all" : "deadline")),
          },
          {
            label: "Campus Events",
            value: kpiStats.events,
            sub: "Calendar coverage",
            icon: <FileText size={16} />,
            active: layerFilter === "event",
            onClick: () =>
              setLayerFilter((prev) => (prev === "event" ? "all" : "event")),
          },
          {
            label: "Overdue / Urgent",
            value: kpiStats.overdue,
            sub: kpiStats.overdue > 0 ? "Needs attention" : "All on schedule",
            icon: <AlertTriangle size={16} />,
            highlight: kpiStats.overdue > 0,
            active: layerFilter === "overdue",
            onClick: () =>
              setLayerFilter((prev) => (prev === "overdue" ? "all" : "overdue")),
          },
        ].map((kpi, idx) => (
          <AdminKpiCard
            key={kpi.label}
            {...kpi}
            loading={loading}
            index={idx}
            actionLabel={kpi.active ? "CLEAR ×" : "FILTER →"}
          />
        ))}
      </div>

      {/* 2. INTERACTIVE CALENDAR CONTROL BAR */}
      <div className="backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        {/* Month Navigation */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center border border-[#E2E8F0] dark:border-neutral-800 bg-white dark:bg-[#141416] rounded-lg">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-2 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-3 font-serif font-bold text-base sm:text-lg uppercase tracking-tight text-[#1A1A1A] dark:text-white min-w-[165px] text-center">
              {cursorDate.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-2 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 transition-colors"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            type="button"
            onClick={jumpToToday}
            className="px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-neutral-800 bg-white dark:bg-[#141416] font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]"
          >
            Today
          </button>
        </div>

        {/* Color-Coded Layer Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {LAYER_FILTERS.map((lf) => {
            const active = layerFilter === lf.id;
            return (
              <button
                key={lf.id}
                type="button"
                onClick={() => setLayerFilter(lf.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider whitespace-nowrap border transition-colors ${
                  active
                    ? "bg-[#7A1324] text-white border-[#7A1324]"
                    : "bg-white dark:bg-[#141416] border-[#E2E8F0] dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-[#7A1324]"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${active ? "bg-white" : lf.dot}`}
                />
                {lf.label}
              </button>
            );
          })}
        </div>

        {/* View Switcher */}
        <div className="inline-flex border border-[#E2E8F0] dark:border-neutral-800 bg-white dark:bg-[#141416] rounded-lg p-0.5 shrink-0">
          {[
            { id: "monthly", label: "Month Grid" },
            { id: "agenda", label: "Agenda List" },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setViewMode(v.id)}
              className={`px-3 py-1.5 rounded font-mono text-[11px] font-bold uppercase tracking-wider transition-colors ${
                viewMode === v.id
                  ? "bg-[#7A1324] text-white"
                  : "text-neutral-600 dark:text-neutral-300 hover:text-[#1A1A1A] dark:hover:text-white"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. MAIN SPLIT WORKSPACE (8/4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Primary Calendar Grid or Agenda List */}
        <div className="lg:col-span-8">
          {loading ? (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 text-center font-serif italic text-neutral-500">
              Loading newsroom production schedule...
            </div>
          ) : viewMode === "monthly" ? (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <div className="min-w-[680px]">
                  {/* Day Headers */}
                  <div className="grid grid-cols-7 border-b border-[#E2E8F0] dark:border-neutral-800 bg-[#F8FAFC] dark:bg-[#141416]">
                    {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                      <div
                        key={d}
                        className="p-2.5 text-center font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
                      >
                        {d}
                      </div>
                    ))}
                  </div>

                  {/* 7-Column Grid */}
                  <div className="grid grid-cols-7">
                    {monthCells.map((cell) => {
                      const dayItems = filteredItems.filter(
                        (i) => i.date === cell.iso
                      );
                      const isToday = cell.iso === todayIso;
                      const isSelected = cell.iso === selectedDateIso;

                      return (
                        <div
                          key={cell.iso}
                          onClick={() => setSelectedDateIso(cell.iso)}
                          className={`min-h-[115px] border-r border-b border-[#E2E8F0] dark:border-neutral-800 p-2 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                            !cell.inMonth
                              ? "bg-neutral-50/70 dark:bg-[#121214] text-neutral-400"
                              : "bg-white dark:bg-[#18181B] hover:bg-[#F8FAFC] dark:hover:bg-white/[0.02]"
                          } ${
                            isSelected
                              ? "ring-2 ring-inset ring-[#7A1324] bg-[#7A1324]/[0.03]"
                              : ""
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                isToday
                                  ? "bg-[#7A1324] text-white w-6 h-6 rounded-full flex items-center justify-center"
                                  : cell.inMonth
                                    ? "text-[#1A1A1A] dark:text-neutral-200"
                                    : "text-neutral-400 dark:text-neutral-600"
                              }`}
                            >
                              {cell.day}
                            </span>
                            {canManage && tableReady && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setForm({ ...EMPTY_ENTRY, scheduled_date: cell.iso });
                                  setModalOpen(true);
                                }}
                                className="w-5 h-5 rounded flex items-center justify-center text-neutral-400 hover:bg-[#7A1324] hover:text-white transition-colors text-xs font-bold"
                                title="Add on this date"
                              >
                                +
                              </button>
                            )}
                          </div>

                          <div className="space-y-1">
                            {dayItems.slice(0, 3).map((item) => {
                              const st = LAYER_STYLES[item.layer] || LAYER_STYLES.article;
                              return (
                                <div
                                  key={item.id}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-sans font-medium truncate flex items-center gap-1 ${st.chip}`}
                                  title={item.title}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`}
                                  />
                                  <span className="truncate">{item.title}</span>
                                </div>
                              );
                            })}
                            {dayItems.length > 3 && (
                              <span className="block font-mono text-[9px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] pl-1">
                                +{dayItems.length - 3} more
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* AGENDA LIST VIEW */
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl divide-y divide-[#E2E8F0] dark:divide-neutral-800 overflow-hidden">
              {monthAgendaItems.length === 0 ? (
                <div className="p-12 text-center font-serif font-bold text-sm text-[#1A1A1A] dark:text-neutral-200">
                  No scheduled items or deadlines for this month.
                </div>
              ) : (
                monthAgendaItems.map((item) => {
                  const st = LAYER_STYLES[item.layer] || LAYER_STYLES.article;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedDateIso(item.date)}
                      className={`w-full text-left p-4 flex items-start justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-white/[0.02] transition-colors ${
                        selectedDateIso === item.date ? "bg-[#7A1324]/[0.04]" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                            <span className="font-bold text-[#7A1324] tabular-nums">
                              {item.date}
                            </span>
                            <span>&bull;</span>
                            <span>{st.label}</span>
                            {item.section && (
                              <>
                                <span>&bull;</span>
                                <span>{item.section}</span>
                              </>
                            )}
                          </div>
                          <p className="font-serif font-bold text-sm text-[#1A1A1A] dark:text-white mt-0.5 truncate">
                            {item.title}
                          </p>
                          {item.meta && (
                            <p className="font-sans text-xs text-neutral-500 mt-0.5">
                              {item.meta}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase tracking-wider ${st.chip}`}
                      >
                        {item.status}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Contextual Day Agenda Drawer */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 self-start backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-[#E2E8F0] dark:border-neutral-800 pb-4 flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324]">
                Day Agenda
              </p>
              <h2 className="font-serif font-bold text-lg uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-0.5">
                {selectedDateLabel}
              </h2>
            </div>
            {canManage && tableReady && (
              <button
                type="button"
                onClick={() => {
                  setForm({ ...EMPTY_ENTRY, scheduled_date: selectedDateIso });
                  setModalOpen(true);
                }}
                className="px-2.5 py-1.5 rounded bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-[10px] font-bold uppercase tracking-wider shrink-0"
              >
                + Add
              </button>
            )}
          </div>

          {selectedDayItems.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="font-serif font-bold text-sm text-[#1A1A1A] dark:text-neutral-200">
                No items scheduled for this date.
              </p>
              <p className="font-sans text-xs text-neutral-500">
                Select another date cell or click + Add to schedule an entry.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDayItems.map((item) => {
                const st = LAYER_STYLES[item.layer] || LAYER_STYLES.article;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-lg bg-white dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border font-mono text-[9px] font-bold uppercase tracking-wider ${st.chip}`}
                      >
                        {st.label} &bull; {item.status}
                      </span>

                      <div className="flex items-center gap-1">
                        {item.to && (
                          <button
                            type="button"
                            onClick={() => navigate(item.to)}
                            className="p-1 text-neutral-400 hover:text-[#7A1324]"
                            title="Open item"
                          >
                            <ExternalLink size={13} />
                          </button>
                        )}
                        {item.editable && canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setForm(item.raw);
                                setModalOpen(true);
                              }}
                              className="p-1 text-neutral-400 hover:text-[#7A1324]"
                              title="Edit entry"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.rawId)}
                              className="p-1 text-neutral-400 hover:text-red-600"
                              title="Delete entry"
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <p className="font-serif font-bold text-sm text-[#1A1A1A] dark:text-white leading-snug">
                      {item.title}
                    </p>

                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      {item.section} {item.meta ? `• ${item.meta}` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* SCHEDULE ITEM MODAL */}
      <ResponsiveModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit Calendar Entry" : "Schedule Calendar Item"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full border border-[#E2E8F0] rounded-lg px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
                Entry Type
              </label>
              <select
                value={form.entry_type}
                onChange={(e) => setForm({ ...form, entry_type: e.target.value })}
                className="w-full border border-[#E2E8F0] rounded-lg px-3 py-2 text-sm bg-white"
              >
                <option value="article_schedule">Article Publication</option>
                <option value="special_report">Special Report</option>
                <option value="event_coverage">Event Coverage</option>
                <option value="deadline">Editorial Deadline</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
                Section
              </label>
              <select
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="w-full border border-[#E2E8F0] rounded-lg px-3 py-2 text-sm bg-white"
              >
                {EDITORIAL_SECTIONS.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
                Scheduled Date *
              </label>
              <input
                type="date"
                required
                value={form.scheduled_date}
                onChange={(e) =>
                  setForm({ ...form, scheduled_date: e.target.value })
                }
                className="w-full border border-[#E2E8F0] rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
                Lead Writer / Editor
              </label>
              <input
                type="text"
                value={form.lead_name}
                onChange={(e) =>
                  setForm({ ...form, lead_name: e.target.value })
                }
                className="w-full border border-[#E2E8F0] rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full border border-[#E2E8F0] rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              {saving ? "Saving..." : "Save Entry"}
            </button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
