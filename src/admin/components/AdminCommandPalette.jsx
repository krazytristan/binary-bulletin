import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { canAccessPage } from "../../utils/rbac";
import {
  Search,
  Plus,
  LayoutDashboard,
  FileText,
  ClipboardList,
  CheckSquare,
  Calendar,
  CalendarDays,
  Megaphone,
  Image as ImageIcon,
  Camera,
  Video,
  Layers,
  LayoutTemplate,
  AlertOctagon,
  MessageSquare,
  Mail,
  BarChart3,
  Activity,
  Award,
  Users,
  Settings,
  CornerDownLeft,
} from "lucide-react";

const QUICK_ACTIONS = [
  {
    id: "act-new-article",
    label: "+ New Article",
    sub: "Open Articles Studio",
    path: "/admin-panel/articles",
    segment: "articles",
    icon: Plus,
    isAction: true,
  },
  {
    id: "act-new-event",
    label: "+ New Event",
    sub: "Schedule Campus Event",
    path: "/admin-panel/events",
    segment: "events",
    icon: Plus,
    isAction: true,
  },
  {
    id: "act-new-announcement",
    label: "+ New Announcement",
    sub: "Draft Official Notice",
    path: "/admin-panel/announcements",
    segment: "announcements",
    icon: Plus,
    isAction: true,
  },
];

const MODULE_ITEMS = [
  { id: "m-dash", label: "Dashboard", sub: "Newsroom Overview", path: "/admin-panel/dashboard", segment: "dashboard", icon: LayoutDashboard },
  { id: "m-art", label: "Articles", sub: "Editorial Stories", path: "/admin-panel/articles", segment: "articles", icon: FileText },
  { id: "m-assign", label: "Editorial Assignments", sub: "Beats & Deadlines", path: "/admin-panel/assignments", segment: "assignments", icon: ClipboardList },
  { id: "m-rev", label: "Review Center", sub: "Copy & Fact-Check Queue", path: "/admin-panel/review-center", segment: "review-center", icon: CheckSquare },
  { id: "m-cal", label: "Publication Calendar", sub: "Production Schedule", path: "/admin-panel/calendar", segment: "calendar", icon: CalendarDays },
  { id: "m-evt", label: "Campus Events", sub: "Activities & Coverage", path: "/admin-panel/events", segment: "events", icon: Calendar },
  { id: "m-ann", label: "Announcements", sub: "Official Notices", path: "/admin-panel/announcements", segment: "announcements", icon: Megaphone },
  { id: "m-med", label: "Media Library", sub: "Digital Asset Vault", path: "/admin-panel/media", segment: "media", icon: ImageIcon },
  { id: "m-gal", label: "Gallery", sub: "Photojournalism Albums", path: "/admin-panel/admingallery", segment: "admingallery", icon: Camera },
  { id: "m-bin", label: "The Binary & Video", sub: "Broadcast & Issues", path: "/admin-panel/adminthebinar", segment: "adminthebinar", icon: Video },
  { id: "m-cat", label: "Publication Sections", sub: "Taxonomy & Navbar", path: "/admin-panel/categories", segment: "categories", icon: Layers },
  { id: "m-home", label: "Homepage CMS", sub: "Front-Page Curation", path: "/admin-panel/homepage", segment: "homepage", icon: LayoutTemplate },
  { id: "m-corr", label: "Corrections", sub: "Errata & Standards", path: "/admin-panel/corrections", segment: "corrections", icon: AlertOctagon },
  { id: "m-comm", label: "Comments", sub: "Reader Moderation", path: "/admin-panel/comments", segment: "comments", icon: MessageSquare },
  { id: "m-msg", label: "Reader Letters", sub: "Correspondence Inbox", path: "/admin-panel/messages", segment: "messages", icon: Mail },
  { id: "m-ana", label: "Analytics", sub: "Audience Telemetry", path: "/admin-panel/analytics", segment: "analytics", icon: BarChart3 },
  { id: "m-act", label: "Activity Logs", sub: "System Audit Trail", path: "/admin-panel/activity", segment: "activity", icon: Activity },
  { id: "m-board", label: "Editorial Board", sub: "Masthead Roster", path: "/admin-panel/editorial-board", segment: "editorial-board", icon: Award },
  { id: "m-users", label: "Staff / Users", sub: "Accounts & Roles", path: "/admin-panel/users", segment: "users", icon: Users },
  { id: "m-set", label: "Settings", sub: "Publication Config", path: "/admin-panel/settings", segment: "settings", icon: Settings },
];

export default function AdminCommandPalette({ isOpen, onClose, role }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const allowedItems = useMemo(() => {
    const all = [...QUICK_ACTIONS, ...MODULE_ITEMS].filter((item) =>
      canAccessPage(role, item.segment)
    );
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q) ||
        item.segment.toLowerCase().includes(q)
    );
  }, [role, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          allowedItems.length === 0 ? 0 : (prev + 1) % allowedItems.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          allowedItems.length === 0
            ? 0
            : (prev - 1 + allowedItems.length) % allowedItems.length
        );
      } else if (e.key === "Enter" && allowedItems[activeIndex]) {
        e.preventDefault();
        navigate(allowedItems[activeIndex].path);
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, allowedItems, activeIndex, navigate, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] p-4 bg-slate-950/55 backdrop-blur-md animate-in fade-in duration-150"
      onClick={() => onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl backdrop-blur-xl bg-white/90 dark:bg-[#18181B]/90 border border-white/80 dark:border-white/10 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)] overflow-hidden animate-in zoom-in-95 fade-in duration-150"
      >
        {/* Search Input Bar */}
        <div className="px-4 py-3.5 border-b border-[#E2E8F0]/70 dark:border-white/10 flex items-center gap-3">
          <Search size={16} className="text-[#7A1324] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module or trigger action (+ New Article, Events, Logs)..."
            className="flex-1 bg-transparent text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
          />
          <kbd className="px-2 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 font-mono text-[10px] font-bold text-neutral-500">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[52vh] overflow-y-auto p-2 space-y-0.5">
          {allowedItems.length === 0 ? (
            <div className="py-10 text-center font-mono text-xs uppercase text-neutral-400">
              No matching modules or actions
            </div>
          ) : (
            allowedItems.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    navigate(item.path);
                    onClose?.();
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
                    active
                      ? "bg-[#7A1324] text-white"
                      : "text-neutral-800 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`p-1.5 rounded-lg shrink-0 ${
                        active
                          ? "bg-white/20 text-white"
                          : item.isAction
                            ? "bg-[#7A1324]/10 text-[#7A1324] dark:text-rose-400"
                            : "bg-slate-100 dark:bg-neutral-800 text-neutral-500"
                      }`}
                    >
                      <Icon size={14} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{item.label}</p>
                      <p
                        className={`font-mono text-[10px] uppercase tracking-wider truncate ${
                          active ? "text-white/80" : "text-neutral-400"
                        }`}
                      >
                        {item.sub}
                      </p>
                    </div>
                  </div>

                  {active && (
                    <CornerDownLeft size={13} className="text-white/80 shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-[#E2E8F0]/70 dark:border-white/10 bg-slate-50/70 dark:bg-neutral-900/60 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-neutral-400">
          <span>↑↓ NAVIGATE • ↵ OPEN</span>
          <span>NEWSROOM COMMAND PALETTE</span>
        </div>
      </div>
    </div>
  );
}
