import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { formatDate, EDITORIAL_SECTIONS } from "../../utils/editorial";
import { hasPermission } from "../../utils/rbac";
import { checkTableExists, logActivity } from "../../utils/cmsService";
import ResponsiveModal from "../../components/ResponsiveModal";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Edit3,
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

const TYPE_BADGES = {
  article_schedule: "bg-blue-100 text-[#7A1324] border-blue-300",
  special_report: "bg-[#7A1324] text-white border-[#7A1324]",
  event_coverage: "bg-emerald-100 text-emerald-900 border-emerald-300",
  deadline: "bg-amber-100 text-amber-900 border-amber-300",
};

export default function PublicationCalendar() {
  const { profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageCalendar");

  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("monthly"); // monthly | weekly | daily
  const [cursorDate, setCursorDate] = useState(new Date());

  const [calendarEntries, setCalendarEntries] = useState([]);
  const [scheduledArticles, setScheduledArticles] = useState([]);
  const [events, setEvents] = useState([]);
  const [assignments, setAssignments] = useState([]);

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

      const [calRes, artRes, evtRes, assRes] = await Promise.all([
        hasCal
          ? supabase.from("publication_calendar").select("*").order("scheduled_date", { ascending: true })
          : Promise.resolve({ data: [] }),
        supabase
          .from("articles")
          .select("id, title, category, status, scheduled_at, published_at, author_name")
          .in("status", ["scheduled", "published"])
          .order("scheduled_at", { ascending: true }),
        supabase.from("events").select("id, title, event_date, location").order("event_date", { ascending: true }),
        hasAssign
          ? supabase.from("editorial_assignments").select("id, title, section, deadline, writer_name, status")
          : Promise.resolve({ data: [] }),
      ]);

      setCalendarEntries(calRes.data || []);
      setScheduledArticles(artRes.data || []);
      setEvents(evtRes.data || []);
      setAssignments(assRes.data || []);
    } catch (err) {
      console.error("Calendar load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Unified timeline items keyed by YYYY-MM-DD
  const unifiedItems = useMemo(() => {
    const items = [];
    calendarEntries.forEach((c) => {
      items.push({
        id: `cal-${c.id}`,
        rawId: c.id,
        editable: true,
        raw: c,
        date: c.scheduled_date,
        title: c.title,
        type: c.entry_type,
        section: c.section,
        meta: c.lead_name || c.status,
      });
    });
    scheduledArticles.forEach((a) => {
      const d = (a.scheduled_at || a.published_at || "").slice(0, 10);
      if (!d) return;
      items.push({
        id: `art-${a.id}`,
        date: d,
        title: `${a.status === "scheduled" ? "[Scheduled] " : "[Published] "}${a.title}`,
        type: "article_schedule",
        section: a.category || "News",
        meta: a.author_name || "",
      });
    });
    events.forEach((ev) => {
      if (!ev.event_date) return;
      items.push({
        id: `evt-${ev.id}`,
        date: ev.event_date.slice(0, 10),
        title: `[Event] ${ev.title}`,
        type: "event_coverage",
        section: "Events",
        meta: ev.location || "",
      });
    });
    assignments.forEach((as) => {
      if (!as.deadline) return;
      items.push({
        id: `asg-${as.id}`,
        date: as.deadline.slice(0, 10),
        title: `[Deadline] ${as.title}`,
        type: "deadline",
        section: as.section,
        meta: as.writer_name || "",
      });
    });
    return items;
  }, [calendarEntries, scheduledArticles, events, assignments]);

  const monthDays = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(cursorDate.getDate() - cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      return {
        iso,
        label: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
      };
    });
  }, [cursorDate]);

  const selectedDayIso = cursorDate.toISOString().slice(0, 10);

  const shiftPeriod = (dir) => {
    const next = new Date(cursorDate);
    if (viewMode === "monthly") next.setMonth(next.getMonth() + dir);
    else if (viewMode === "weekly") next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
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
        const { error } = await supabase.from("publication_calendar").update(payload).eq("id", form.id);
        if (error) throw error;
        showToast("success", "Calendar entry updated.");
      } else {
        payload.created_by = profile?.id || null;
        const { error } = await supabase.from("publication_calendar").insert([payload]);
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
    const { error } = await supabase.from("publication_calendar").delete().eq("id", id);
    if (error) showToast("error", error.message);
    else {
      showToast("success", "Entry removed.");
      loadData();
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`p-3.5 border-2 text-xs font-bold uppercase tracking-wider flex items-center justify-between ${
            toast.type === "error"
              ? "bg-red-50 border-[#A52A36] text-[#7A1324]"
              : "bg-emerald-50 border-emerald-700 text-emerald-900"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {!tableReady && (
        <div className="bg-amber-50 border-2 border-amber-500 p-4 text-xs text-amber-950">
          <strong>Note:</strong> Run{" "}
          <code className="font-mono">003_comprehensive_newsroom_upgrade.sql</code> to enable custom calendar planning entries. Existing scheduled articles and events are still shown below.
        </div>
      )}

      {/* HEADER */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Editorial Planning &bull; Schedules &amp; Deadlines
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Publication Calendar
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Track upcoming issue deadlines, scheduled releases, and campus events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border-2 border-[#20232A]">
            {["daily", "weekly", "monthly"].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider ${
                  viewMode === m ? "bg-[#20232A] text-white" : "bg-white text-[#20232A] hover:bg-[#F5F3EF]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center border-2 border-[#20232A] bg-white">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              className="p-2 hover:bg-[#F5F3EF]"
              aria-label="Previous period"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-3 text-xs font-bold uppercase tracking-wider">
              {cursorDate.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
                ...(viewMode === "daily" ? { day: "numeric" } : {}),
              })}
            </span>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              className="p-2 hover:bg-[#F5F3EF]"
              aria-label="Next period"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {canManage && tableReady && (
            <button
              type="button"
              onClick={() => {
                setForm({ ...EMPTY_ENTRY, scheduled_date: selectedDayIso });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 bg-[#7A1324] text-white px-4 py-2 text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
            >
              <Plus size={15} /> Plan Entry
            </button>
          )}
        </div>
      </div>

      {/* CALENDAR VIEW */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center text-sm font-serif italic text-gray-500">
          Loading publication schedule...
        </div>
      ) : viewMode === "monthly" ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-x-auto">
          <div className="min-w-[720px] grid grid-cols-7 border-b-2 border-[#20232A] bg-[#F5F3EF]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="p-2.5 text-center text-[11px] font-bold uppercase tracking-widest text-[#20232A]">
                {d}
              </div>
            ))}
          </div>
          <div className="min-w-[720px] grid grid-cols-7">
            {monthDays.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="min-h-[110px] border-r border-b border-gray-200 bg-gray-50/50" />;
              const dayItems = unifiedItems.filter((i) => i.date === cell.iso);
              const isToday = cell.iso === new Date().toISOString().slice(0, 10);
              return (
                <div
                  key={cell.iso}
                  className={`min-h-[115px] border-r border-b border-gray-200 p-2 flex flex-col gap-1 ${
                    isToday ? "bg-red-50/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold ${
                        isToday
                          ? "bg-[#7A1324] text-white w-6 h-6 rounded-full flex items-center justify-center"
                          : "text-gray-600"
                      }`}
                    >
                      {cell.day}
                    </span>
                    {canManage && tableReady && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...EMPTY_ENTRY, scheduled_date: cell.iso });
                          setModalOpen(true);
                        }}
                        className="text-[10px] text-gray-400 hover:text-[#7A1324]"
                        title="Add entry on this date"
                      >
                        +
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayItems.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className={`text-[10px] px-1.5 py-1 border truncate font-medium ${
                          TYPE_BADGES[item.type] || TYPE_BADGES.article_schedule
                        }`}
                        title={item.title}
                      >
                        {item.title}
                      </div>
                    ))}
                    {dayItems.length > 3 && (
                      <p className="text-[10px] font-bold text-[#7A1324]">+{dayItems.length - 3} more</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === "weekly" ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((wd) => {
            const dayItems = unifiedItems.filter((i) => i.date === wd.iso);
            return (
              <div key={wd.iso} className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-3 flex flex-col gap-2 min-h-[220px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A1324] border-b border-gray-200 pb-2">
                  {wd.label}
                </p>
                {dayItems.length === 0 ? (
                  <p className="text-xs font-serif italic text-gray-400">No items scheduled</p>
                ) : (
                  dayItems.map((item) => (
                    <div
                      key={item.id}
                      className={`p-2 border text-xs ${TYPE_BADGES[item.type] || TYPE_BADGES.article_schedule}`}
                    >
                      <p className="font-bold leading-snug">{item.title}</p>
                      <p className="text-[10px] opacity-80 mt-0.5">{item.section}</p>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 space-y-3">
          <h3 className="font-serif font-black text-lg text-[#20232A]">
            Schedule for {formatDate(selectedDayIso)}
          </h3>
          {unifiedItems.filter((i) => i.date === selectedDayIso).length === 0 ? (
            <p className="text-sm font-serif italic text-gray-500">
              No articles, special reports, events, or deadlines scheduled for this date.
            </p>
          ) : (
            unifiedItems
              .filter((i) => i.date === selectedDayIso)
              .map((item) => (
                <div
                  key={item.id}
                  className="p-4 border-2 border-gray-200 flex items-center justify-between gap-4"
                >
                  <div>
                    <span
                      className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 border mb-1 ${
                        TYPE_BADGES[item.type] || TYPE_BADGES.article_schedule
                      }`}
                    >
                      {item.type.replace(/_/g, " ")}
                    </span>
                    <p className="font-serif font-bold text-base text-[#20232A]">{item.title}</p>
                    <p className="text-xs text-gray-500">
                      {item.section} {item.meta ? `• ${item.meta}` : ""}
                    </p>
                  </div>
                  {item.editable && canManage && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...EMPTY_ENTRY, ...item.raw });
                          setModalOpen(true);
                        }}
                        className="p-2 border border-gray-300 hover:border-[#7A1324]"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.rawId)}
                        className="p-2 border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))
          )}
        </div>
      )}

      {/* MODAL */}
      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit Calendar Entry" : "Plan Publication Entry"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                Entry Type
              </label>
              <select
                value={form.entry_type}
                onChange={(e) => setForm({ ...form, entry_type: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white"
              >
                <option value="article_schedule">Article Publication</option>
                <option value="special_report">Special Report</option>
                <option value="event_coverage">Event Coverage</option>
                <option value="deadline">Editorial Deadline</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                Section
              </label>
              <select
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white"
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
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                Scheduled Date *
              </label>
              <input
                type="date"
                required
                value={form.scheduled_date}
                onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                Lead Writer / Editor
              </label>
              <input
                type="text"
                value={form.lead_name}
                onChange={(e) => setForm({ ...form, lead_name: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 border border-gray-300 text-xs font-bold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
            >
              {saving ? "Saving..." : "Save Entry"}
            </button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
