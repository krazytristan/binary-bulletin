import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { slugify, logActivity } from "../../utils/cmsService";
import { normalizeCategoryName } from "../../utils/editorial";
import {
  AdminPageHeader,
  AdminKpiCard,
  AdminKpiGrid,
  AdminPagination,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import {
  Plus,
  Edit3,
  Trash2,
  FolderTree,
  CheckCircle2,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Users,
  FileText,
  Layers,
  X,
  Loader2,
  Globe,
  ShieldAlert,
  Check,
} from "lucide-react";

const LOCAL_ACCENT_KEY = "bb_section_accent_colors_v1";

const ACCENT_PRESETS = [
  { label: "Deep Maroon", hex: "#7A1324" },
  { label: "Slate Navy", hex: "#1E3A5F" },
  { label: "Forest Ink", hex: "#14532D" },
  { label: "Amber Gold", hex: "#B45309" },
  { label: "Royal Plum", hex: "#581C87" },
  { label: "Charcoal", hex: "#27272A" },
];

const EMPTY_CATEGORY = {
  id: null,
  name: "",
  slug: "",
  description: "",
  sort_order: 1,
  is_active: true,
  assigned_editor_id: "",
  featured_image: "",
  allow_comments: true,
  accent_color: "#7A1324",
};

function loadAccentColors() {
  try {
    const raw = localStorage.getItem(LOCAL_ACCENT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAccentColors(map) {
  try {
    localStorage.setItem(LOCAL_ACCENT_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export default function Categories() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageCategories");

  const [categories, setCategories] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [articleStats, setArticleStats] = useState({});
  const [accentMap, setAccentMap] = useState(() => loadAccentColors());
  const [loading, setLoading] = useState(true);

  // Filter & pagination state wired to KPI cards
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  // Slide-over drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [saving, setSaving] = useState(false);

  // Modals & preview state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [mastheadPreviewOpen, setMastheadPreviewOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, profRes, artRes] = await Promise.all([
        supabase
          .from("categories")
          .select("*")
          .order("created_at", { ascending: true }),
        supabase.from("profiles").select("id, full_name, email, role"),
        supabase.from("articles").select("id, category, category_id, status"),
      ]);

      const rows = (catRes.data || []).sort(
        (a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999)
      );
      setCategories(rows);
      setProfiles(profRes.data || []);

      const stats = {};
      const allArticles = artRes.data || [];
      rows.forEach((cat) => {
        const catLower = (cat.name || "").trim().toLowerCase();
        const matching = allArticles.filter((a) => {
          if (a.category_id && a.category_id === cat.id) return true;
          const norm = normalizeCategoryName(a.category).toLowerCase();
          return norm === catLower;
        });
        const published = matching.filter(
          (a) => (a.status || "").toLowerCase() === "published"
        ).length;
        const drafts = matching.length - published;
        stats[cat.name] = {
          total: matching.length,
          published,
          drafts,
        };
      });
      setArticleStats(stats);
    } catch (err) {
      console.error("Categories load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Editor-eligible staff dropdown list
  const editorProfiles = useMemo(() => {
    const eligible = profiles.filter((p) => {
      const r = (p.role || "").toLowerCase();
      return (
        r.includes("editor") ||
        r.includes("eic") ||
        r.includes("admin") ||
        r.includes("adviser")
      );
    });
    return eligible.length > 0 ? eligible : profiles;
  }, [profiles]);

  const getEditorProfile = (editorId) => {
    if (!editorId) return null;
    return profiles.find((p) => p.id === editorId) || null;
  };

  const getAccentColor = (cat) =>
    cat.accent_color || accentMap[cat.id] || accentMap[cat.name] || "#7A1324";

  const openCreate = () => {
    if (!canManage) return;
    setSlugTouched(false);
    setForm({
      ...EMPTY_CATEGORY,
      sort_order: categories.length + 1,
    });
    setDrawerOpen(true);
  };

  const openEdit = (cat) => {
    setSlugTouched(true);
    setForm({
      id: cat.id,
      name: cat.name || "",
      slug: cat.slug || slugify(cat.name || ""),
      description: cat.description || "",
      sort_order: cat.sort_order ?? 1,
      is_active: cat.is_active !== false,
      assigned_editor_id: cat.editor_id || cat.assigned_editor_id || "",
      featured_image: cat.featured_image || "",
      allow_comments: cat.allow_comments !== false,
      accent_color: getAccentColor(cat),
    });
    setDrawerOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    if (!form.name.trim()) {
      showToast("error", "Section name is required.");
      return;
    }

    setSaving(true);
    const cleanName = form.name.trim();
    const cleanSlug = form.slug.trim() || slugify(cleanName);

    // Save accent color locally so it always persists cleanly
    setAccentMap((prev) => {
      const next = {
        ...prev,
        [cleanName]: form.accent_color || "#7A1324",
      };
      if (form.id) next[form.id] = form.accent_color || "#7A1324";
      saveAccentColors(next);
      return next;
    });

    const basePayload = {
      name: cleanName,
      description: form.description.trim() || null,
    };

    const extendedPayload = {
      ...basePayload,
      slug: cleanSlug,
      sort_order: Number(form.sort_order) || 0,
      is_active: Boolean(form.is_active),
      editor_id: form.assigned_editor_id || null,
      featured_image: form.featured_image.trim() || null,
      allow_comments: Boolean(form.allow_comments),
    };

    try {
      const exec = async (payload) => {
        if (form.id) {
          return supabase.from("categories").update(payload).eq("id", form.id);
        }
        return supabase.from("categories").insert(payload);
      };

      let { error } = await exec(extendedPayload);
      let usedFallback = false;
      if (error && /column .* does not exist/i.test(error.message || "")) {
        usedFallback = true;
        const retry = await exec(basePayload);
        error = retry.error;
      }

      if (error) throw error;

      await logActivity({
        action: `${form.id ? "Updated" : "Created"} section "${cleanName}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "category",
      });

      showToast(
        "success",
        usedFallback
          ? "Section saved (core fields). Apply SQL migration for ordering & section editors."
          : `Section "${cleanName}" saved.`
      );
      setDrawerOpen(false);
      loadData();
    } catch (err) {
      showToast("error", err.message || "Failed to save section.");
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (index, direction) => {
    if (!canManage) return;
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= filteredCategories.length) return;
    const current = filteredCategories[index];
    const target = filteredCategories[swapIdx];

    try {
      const { error } = await supabase
        .from("categories")
        .update({ sort_order: target.sort_order ?? swapIdx + 1 })
        .eq("id", current.id);
      if (error) throw error;

      await supabase
        .from("categories")
        .update({ sort_order: current.sort_order ?? index + 1 })
        .eq("id", target.id);

      loadData();
    } catch {
      showToast(
        "error",
        "Ordering requires running 001_editorial_cms_upgrade.sql."
      );
    }
  };

  const handleToggleActive = async (cat) => {
    if (!canManage) return;
    const nextActive = !(cat.is_active !== false);
    try {
      const { error } = await supabase
        .from("categories")
        .update({ is_active: nextActive })
        .eq("id", cat.id);
      if (error) throw error;
      showToast(
        "success",
        nextActive
          ? `"${cat.name}" is now visible in navbar.`
          : `"${cat.name}" hidden from navbar.`
      );
      loadData();
    } catch {
      showToast(
        "error",
        "Active status toggle requires 001_editorial_cms_upgrade.sql."
      );
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canManage) return;
    const associatedCount = articleStats[deleteTarget.name]?.total || 0;
    if (associatedCount > 0) {
      showToast(
        "error",
        `Cannot delete "${deleteTarget.name}" while ${associatedCount} article(s) are assigned to it. Reassign those articles or hide the section instead.`
      );
      setDeleteTarget(null);
      return;
    }

    try {
      const { data: deletedRows, error } = await supabase
        .from("categories")
        .delete()
        .eq("id", deleteTarget.id)
        .select("id");
      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          "Delete blocked by Row Level Security (RLS) or section not found."
        );
      }

      await logActivity({
        action: `Deleted section "${deleteTarget.name}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "category",
      });
      showToast("success", `Section "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast("error", err.message || "Delete failed.");
    }
  };

  // KPI computations
  const kpiMetrics = useMemo(() => {
    const totalSections = categories.length;
    const activeInNav = categories.filter((c) => c.is_active !== false).length;
    const assignedEditors = categories.filter(
      (c) => Boolean(c.editor_id || c.assigned_editor_id)
    ).length;
    const totalCategorizedArticles = Object.values(articleStats).reduce(
      (sum, item) => sum + (item?.total || 0),
      0
    );
    return {
      totalSections,
      activeInNav,
      assignedEditors,
      totalCategorizedArticles,
    };
  }, [categories, articleStats]);

  // Visible navbar sections for live preview
  const visibleNavSections = useMemo(
    () => categories.filter((c) => c.is_active !== false),
    [categories]
  );

  // Filtered taxonomy grid
  const filteredCategories = useMemo(() => {
    if (activeFilter === "ACTIVE") {
      return categories.filter((c) => c.is_active !== false);
    }
    if (activeFilter === "ASSIGNED") {
      return categories.filter((c) =>
        Boolean(c.editor_id || c.assigned_editor_id)
      );
    }
    if (activeFilter === "WITH_ARTICLES") {
      return categories.filter((c) => (articleStats[c.name]?.total || 0) > 0);
    }
    return categories;
  }, [categories, activeFilter, articleStats]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeFilter, pageSize]);

  const paginatedCategories = useMemo(() => {
    if (pageSize === "ALL") return filteredCategories;
    const start = (currentPage - 1) * pageSize;
    return filteredCategories.slice(start, start + pageSize);
  }, [filteredCategories, currentPage, pageSize]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border backdrop-blur-md text-xs font-mono uppercase tracking-wider flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 ${
            toast.type === "error"
              ? "bg-red-950/95 border-red-700 text-red-100"
              : "bg-[#18181B]/95 border-[#7A1324]/60 text-white"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          {toast.text}
        </div>
      )}

      {/* Standardized Top Page Header */}
      <AdminPageHeader
        section="MEDIA & ISSUES • TAXONOMY & NAVIGATION"
        title="PUBLICATION SECTIONS"
        subtitle="Organize newsroom beats, configure public masthead navigation order, assign Section Editors, and manage section visibility."
        actions={
          <>
            <button
              type="button"
              onClick={() => setMastheadPreviewOpen(true)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <Globe size={14} />
              PREVIEW MASTHEAD NAV
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openCreate}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                <Plus size={14} />
                NEW SECTION
              </button>
            )}
          </>
        }
      />

      {/* Read-only Role Banner */}
      {!canManage && (
        <div className="backdrop-blur-md bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl px-4 py-3 flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            You are viewing publication beats in <strong>read-only mode</strong>. Only Editor-in-Chief, Managing Editor, Adviser, or Super Admin roles can create, reorder, or delete sections.
          </span>
        </div>
      )}

      {/* 4-Card Glassmorphic KPI Strip */}
      <AdminKpiGrid columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          index={0}
          label="TOTAL SECTIONS"
          value={kpiMetrics.totalSections}
          sub="Configured newsroom beats"
          icon={Layers}
          active={activeFilter === "ALL"}
          onClick={() => setActiveFilter("ALL")}
        />
        <AdminKpiCard
          index={1}
          label="ACTIVE IN NAVBAR"
          value={kpiMetrics.activeInNav}
          sub="Visible on public masthead"
          icon={Eye}
          active={activeFilter === "ACTIVE"}
          onClick={() => setActiveFilter("ACTIVE")}
        />
        <AdminKpiCard
          index={2}
          label="ASSIGNED EDITORS"
          value={kpiMetrics.assignedEditors}
          sub="Beats with lead editors"
          icon={Users}
          active={activeFilter === "ASSIGNED"}
          onClick={() => setActiveFilter("ASSIGNED")}
        />
        <AdminKpiCard
          index={3}
          label="TOTAL CATEGORIZED ARTICLES"
          value={kpiMetrics.totalCategorizedArticles}
          sub="Published & draft coverage"
          icon={FileText}
          active={activeFilter === "WITH_ARTICLES"}
          onClick={() => setActiveFilter("WITH_ARTICLES")}
        />
      </AdminKpiGrid>

      {/* Live Public Masthead Navigation Bar Preview */}
      <div className="bg-[#FAF9F6] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 rounded-xl px-5 py-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              LIVE PUBLIC NAVIGATION PREVIEW
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
            {visibleNavSections.length} VISIBLE ITEMS IN ORDER
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#E5E2DC]/70 dark:border-neutral-800/80">
          {visibleNavSections.length === 0 ? (
            <span className="font-mono text-xs italic text-neutral-400">
              No active sections in public navbar.
            </span>
          ) : (
            visibleNavSections.map((sec, idx) => (
              <div
                key={`nav-${sec.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#18181B] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-neutral-200"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: getAccentColor(sec) }}
                />
                <span>{sec.name}</span>
                {idx < visibleNavSections.length - 1 && (
                  <span className="text-neutral-300 dark:text-neutral-700 ml-1">
                    /
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Filter Indicator Pill Bar */}
      {activeFilter !== "ALL" && (
        <div className="flex items-center justify-between px-4 py-2 rounded-lg bg-white/80 dark:bg-[#18181B]/80 border border-[#E2E8F0] dark:border-neutral-800">
          <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            FILTERED BY:{" "}
            <strong className="text-[#7A1324] dark:text-rose-400">
              {activeFilter.replace("_", " ")}
            </strong>{" "}
            ({filteredCategories.length} sections)
          </span>
          <button
            type="button"
            onClick={() => setActiveFilter("ALL")}
            className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 hover:underline"
          >
            RESET FILTER
          </button>
        </div>
      )}

      {/* Interactive Section Cards / Reorderable Taxonomy Grid */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#7A1324]" />
          <span className="font-mono text-[11px] uppercase tracking-widest text-neutral-400">
            Loading publication sections...
          </span>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 text-center space-y-2">
          <FolderTree className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700" />
          <p className="font-serif text-lg font-bold text-neutral-800 dark:text-neutral-200">
            No publication sections match this filter
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Reset the filter or create a new newsroom beat to get started.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {paginatedCategories.map((cat) => {
              const idx = filteredCategories.findIndex((c) => c.id === cat.id);
              const isActive = cat.is_active !== false;
            const editor = getEditorProfile(
              cat.editor_id || cat.assigned_editor_id
            );
            const stat = articleStats[cat.name] || {
              total: 0,
              published: 0,
              drafts: 0,
            };
            const accent = getAccentColor(cat);
            const orderLabel = String(cat.sort_order ?? idx + 1).padStart(
              2,
              "0"
            );

            return (
              <div
                key={cat.id}
                className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-5 flex flex-col justify-between transition-all duration-300 hover:border-[#7A1324]/40 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]"
              >
                <div className="space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 font-mono text-[10px] font-bold text-neutral-700 dark:text-neutral-300">
                        #{orderLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-50 dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-800 font-mono text-[10px] text-neutral-500 dark:text-neutral-400 truncate max-w-[140px]">
                        /section/{cat.slug || slugify(cat.name)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold uppercase tracking-wider border ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50"
                            : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700"
                        }`}
                      >
                        {isActive ? "VISIBLE IN NAV" : "HIDDEN / ARCHIVED"}
                      </span>

                      {canManage && (
                        <div className="flex items-center ml-1">
                          <button
                            type="button"
                            onClick={() => handleReorder(idx, -1)}
                            disabled={idx === 0}
                            title="Move Up"
                            className="p-1 rounded text-neutral-400 hover:text-[#7A1324] hover:bg-slate-100 dark:hover:bg-neutral-800 disabled:opacity-30"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReorder(idx, 1)}
                            disabled={idx === filteredCategories.length - 1}
                            title="Move Down"
                            className="p-1 rounded text-neutral-400 hover:text-[#7A1324] hover:bg-slate-100 dark:hover:bg-neutral-800 disabled:opacity-30"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section Identity */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white dark:ring-[#18181B] shadow-sm"
                        style={{ backgroundColor: accent }}
                        title={`Accent ${accent}`}
                      />
                      <h3 className="font-serif text-xl font-bold uppercase tracking-tight text-neutral-900 dark:text-white truncate">
                        {cat.name}
                      </h3>
                    </div>
                    <p className="line-clamp-2 text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed min-h-[2.5rem]">
                      {cat.description ||
                        "No editorial beat description configured yet."}
                    </p>
                  </div>

                  {/* Metrics & Lead Editor Strip */}
                  <div className="pt-3 border-t border-[#E2E8F0]/80 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                      <span>{stat.published} PUBLISHED</span>
                      <span className="mx-1.5 text-neutral-300 dark:text-neutral-700">
                        •
                      </span>
                      <span className="text-neutral-400">
                        {stat.drafts} DRAFTS
                      </span>
                    </div>

                    {editor ? (
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700">
                        <span className="w-4 h-4 rounded-full bg-[#7A1324] text-white font-mono text-[9px] font-bold flex items-center justify-center">
                          {(editor.full_name || editor.email || "E")
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-neutral-700 dark:text-neutral-200 max-w-[120px] truncate">
                          {editor.full_name || editor.email}
                        </span>
                      </div>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        UNASSIGNED
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="mt-5 pt-3.5 border-t border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between gap-2">
                  {/* Visibility Toggle Switch */}
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => handleToggleActive(cat)}
                    className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 disabled:opacity-50"
                    title="Show in Navbar"
                  >
                    <span
                      className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                        isActive
                          ? "bg-[#7A1324]"
                          : "bg-neutral-300 dark:bg-neutral-700"
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                          isActive ? "translate-x-3.5" : "translate-x-0.5"
                        }`}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      {isActive ? "IN NAV" : "HIDDEN"}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {canManage ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(cat)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 hover:text-[#7A1324] transition-colors"
                        >
                          <Edit3 size={12} />
                          EDIT SECTION
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(cat)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-transparent text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:border-red-200 dark:hover:border-red-900/50 transition-colors"
                          title="Delete section"
                        >
                          <Trash2 size={12} />
                          DELETE
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                        {isActive ? <Eye size={12} /> : <EyeOff size={12} />}
                        READ ONLY
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          </div>

          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden">
            <AdminPagination
              currentPage={currentPage}
              totalItems={filteredCategories.length}
              pageSize={pageSize}
              pageSizeOptions={[6, 9, 12, "ALL"]}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="SECTIONS"
              className="border-t-0"
            />
          </div>
        </div>
      )}

      {/* Centered Section Editor Modal (Create & Edit) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200"
          >
            {/* Sticky Modal Header */}
            <div className="shrink-0 px-6 py-4 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between gap-4 bg-white dark:bg-[#18181B]">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                  MEDIA &amp; ISSUES • TAXONOMY EDITOR
                </p>
                <h2 className="font-serif text-xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-0.5">
                  {form.id ? `Edit ${form.name}` : "Create Publication Section"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Drawer Form */}
            <form
              onSubmit={handleSave}
              className="flex-1 overflow-y-auto p-6 space-y-5"
            >
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                  SECTION NAME *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name: val,
                      slug: slugTouched ? prev.slug : slugify(val),
                    }));
                  }}
                  placeholder="e.g. Science & Tech"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                  URL SLUG
                </label>
                <div className="flex items-center rounded-lg border border-[#E2E8F0] dark:border-neutral-700 bg-slate-50 dark:bg-neutral-900 overflow-hidden focus-within:border-[#7A1324]">
                  <span className="px-3 py-2.5 font-mono text-xs text-neutral-400 border-r border-[#E2E8F0] dark:border-neutral-700">
                    /section/
                  </span>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((prev) => ({
                        ...prev,
                        slug: slugify(e.target.value),
                      }));
                    }}
                    placeholder="science-tech"
                    className="flex-1 px-3 py-2.5 font-mono text-xs bg-transparent text-neutral-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                  EDITORIAL BEAT DESCRIPTION
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Shown as the section subheader on the public website..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    ASSIGNED SECTION EDITOR
                  </label>
                  <select
                    value={form.assigned_editor_id}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        assigned_editor_id: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2.5 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  >
                    <option value="">Unassigned</option>
                    {editorProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name || p.email} ({p.role || "Editor"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    NAVBAR DISPLAY ORDER
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        sort_order: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 font-mono text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  />
                </div>
              </div>

              {/* Accent Badge Color Presets */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                  ACCENT BADGE COLOR
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      (form.accent_color || "#7A1324").toUpperCase() ===
                      preset.hex.toUpperCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            accent_color: preset.hex,
                          }))
                        }
                        title={preset.label}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform ${
                          selected
                            ? "ring-2 ring-offset-2 ring-[#7A1324] dark:ring-offset-[#18181B] scale-110"
                            : "hover:scale-105"
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      >
                        {selected && <Check size={14} className="text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-3 pt-2 border-t border-[#E2E8F0] dark:border-neutral-800">
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 cursor-pointer">
                  <div>
                    <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                      Show in Top Navigation Bar
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      Display this beat in the public masthead menu
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(form.is_active)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        is_active: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#7A1324] rounded"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 cursor-pointer">
                  <div>
                    <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                      Allow Public Submissions / Pitches
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      Enable reader comments and campus pitches for this beat
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(form.allow_comments)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        allow_comments: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#7A1324] rounded"
                  />
                </label>
              </div>

              {/* Drawer Footer */}
              <div className="pt-4 border-t border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={ADMIN_PRIMARY_BTN_CLASS}
                >
                  {saving ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={14} />
                  )}
                  {form.id ? "SAVE CHANGES" : "CREATE SECTION"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Masthead Navigation Preview Modal */}
      {mastheadPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-2xl bg-[#FAF9F6] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E2DC] dark:border-neutral-800 flex items-center justify-between bg-white dark:bg-[#18181B]">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400">
                  LIVE PUBLIC MASTHEAD
                </p>
                <h3 className="font-serif text-lg font-bold uppercase text-neutral-900 dark:text-white">
                  Public Website Navigation Preview
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMastheadPreviewOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-8 space-y-6 text-center">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-neutral-400">
                  THE OFFICIAL STUDENT PUBLICATION
                </p>
                <h4 className="font-serif text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
                  THE BINARY BULLETIN
                </h4>
              </div>

              <div className="border-y-2 border-[#1A1A1A] dark:border-neutral-700 py-3 px-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                {visibleNavSections.map((sec) => (
                  <span
                    key={`preview-${sec.id}`}
                    className="font-mono text-xs font-bold uppercase tracking-widest text-[#1A1A1A] dark:text-neutral-200 hover:text-[#7A1324] transition-colors cursor-default"
                  >
                    {sec.name}
                  </span>
                ))}
              </div>

              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono uppercase tracking-wider">
                Showing {visibleNavSections.length} visible section(s) in current navbar sort order
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
                  Delete Publication Section?
                </h3>
                {(articleStats[deleteTarget.name]?.total || 0) > 0 ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                    <strong>{deleteTarget.name}</strong> currently has{" "}
                    <strong>{articleStats[deleteTarget.name]?.total}</strong>{" "}
                    linked article(s). Please reassign those articles or hide this section from the navbar instead.
                  </p>
                ) : (
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                    Are you sure you want to permanently remove{" "}
                    <strong className="text-neutral-900 dark:text-white">
                      {deleteTarget.name}
                    </strong>
                    ? This action cannot be undone.
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                CANCEL
              </button>
              {(articleStats[deleteTarget.name]?.total || 0) === 0 ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors"
                >
                  <Trash2 size={14} />
                  CONFIRM DELETE
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const target = deleteTarget;
                    setDeleteTarget(null);
                    if (target.is_active !== false) {
                      handleToggleActive(target);
                    }
                  }}
                  className={ADMIN_PRIMARY_BTN_CLASS}
                >
                  <EyeOff size={14} />
                  HIDE FROM NAVBAR INSTEAD
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
