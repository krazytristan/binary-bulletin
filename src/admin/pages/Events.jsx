import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import RichTextEditor from "../../components/RichTextEditor";
import {
  AdminPageHeader,
  AdminKpiCard,
  AdminKpiGrid,
  AdminPagination,
  AdminModal,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import {
  Plus,
  Search,
  Trash2,
  Edit3,
  MapPin,
  Clock,
  Loader2,
  Image as ImageIcon,
  X,
  Calendar,
  Star,
  Check,
  CheckSquare,
  Square,
  LayoutGrid,
  List,
  CloudUpload,
  AlertTriangle,
  CheckCircle2,
  Archive,
  Sparkles,
  Link as LinkIcon,
  FolderOpen,
  ArrowLeft,
  Save,
  Send,
  Eye,
} from "lucide-react";

const LOCAL_EVENTS_META_KEY = "bb_events_meta_v1";

const CATEGORY_OPTIONS = [
  "Academic",
  "Student Org",
  "Sports",
  "Seminar / Workshop",
  "Campus-Wide",
];

const EMPTY_FORM = {
  title: "",
  subtitle: "",
  event_date: "",
  event_time: "",
  end_time: "",
  location: "",
  organizer: "The Binary Bulletin",
  category: "Campus-Wide",
  description: "",
  rsvp_url: "",
  image_url: "",
  is_published: true,
  is_featured: false,
  status: "Upcoming",
};

function loadEventsMeta() {
  try {
    const raw = localStorage.getItem(LOCAL_EVENTS_META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveEventsMeta(map) {
  try {
    localStorage.setItem(LOCAL_EVENTS_META_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function extractStorageLocation(rawUrl) {
  if (!rawUrl) return { bucket: null, path: null };
  const match = rawUrl.match(
    /\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/
  );
  if (match) {
    return {
      bucket: decodeURIComponent(match[1]),
      path: decodeURIComponent(match[2]),
    };
  }
  return { bucket: null, path: null };
}

function formatDateChip(dateStr) {
  if (!dateStr) return "TBD";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr).toUpperCase();
  return d
    .toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    })
    .toUpperCase();
}

function resolveEventStatus(ev) {
  if (ev.status) {
    const s = ev.status.toLowerCase();
    if (s === "completed" || s === "past" || s === "archived") return "PAST";
    if (s === "ongoing") return "ONGOING";
    if (s === "upcoming") return "UPCOMING";
  }
  if (!ev.event_date) return "UPCOMING";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const evDate = new Date(ev.event_date);
  evDate.setHours(0, 0, 0, 0);
  if (evDate.getTime() < today.getTime()) return "PAST";
  if (evDate.getTime() === today.getTime()) return "ONGOING";
  return "UPCOMING";
}

export default function Events() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "deleteArticles");
  const posterInputRef = useRef(null);

  const [events, setEvents] = useState([]);
  const [localMeta, setLocalMeta] = useState(() => loadEventsMeta());
  const [loading, setLoading] = useState(true);

  // Filters, view mode & pagination
  const [statusFilter, setStatusFilter] = useState("ALL"); // ALL | UPCOMING | ONGOING | COMPLETED | FEATURED
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState("grid"); // grid | table
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  // Selection & bulk actions
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkUpdating, setBulkUpdating] = useState(false);

  // Slide-over Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [imageError, setImageError] = useState("");
  const [isDraggingPoster, setIsDraggingPoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [previewEventModal, setPreviewEventModal] = useState(false);

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setIsDirty(true);
  };

  // Media library picker modal inside drawer
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaAssets, setMediaAssets] = useState([]);
  const [loadingMediaAssets, setLoadingMediaAssets] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null); // { ids: [], label: "" }
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("events")
        .select("*")
        .order("event_date", { ascending: true });

      if (error) throw error;
      setEvents(data || []);
    } catch (err) {
      console.error("Fetch Error:", err.message);
      showToast("error", "Failed to load campus events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Merge DB rows with local fallback metadata
  const enrichedEvents = useMemo(() => {
    return events.map((ev) => {
      const meta = localMeta[ev.id] || {};
      return {
        ...ev,
        category: ev.category || meta.category || "Campus-Wide",
        organizer: ev.organizer || meta.organizer || "The Binary Bulletin",
        end_time: ev.end_time || meta.end_time || "",
        rsvp_url: ev.rsvp_url || meta.rsvp_url || "",
        is_featured: ev.is_featured ?? meta.is_featured ?? false,
        is_published: ev.is_published ?? meta.is_published ?? true,
        status: ev.status || meta.status || undefined,
      };
    });
  }, [events, localMeta]);

  // KPI metrics
  const kpiStats = useMemo(() => {
    const total = enrichedEvents.length;
    const upcoming = enrichedEvents.filter(
      (e) => resolveEventStatus(e) === "UPCOMING"
    ).length;
    const featured = enrichedEvents.filter((e) => Boolean(e.is_featured)).length;
    const completed = enrichedEvents.filter(
      (e) => resolveEventStatus(e) === "PAST"
    ).length;
    return { total, upcoming, featured, completed };
  }, [enrichedEvents]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enrichedEvents.filter((e) => {
      const st = resolveEventStatus(e);
      if (statusFilter === "UPCOMING" && st !== "UPCOMING") return false;
      if (statusFilter === "ONGOING" && st !== "ONGOING") return false;
      if (statusFilter === "COMPLETED" && st !== "PAST") return false;
      if (statusFilter === "FEATURED" && !e.is_featured) return false;

      if (
        categoryFilter !== "ALL" &&
        (e.category || "").toUpperCase() !== categoryFilter
      ) {
        return false;
      }

      if (q) {
        const hay = `${e.title || ""} ${e.location || ""} ${
          e.organizer || ""
        } ${e.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedEvents, statusFilter, categoryFilter, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [statusFilter, categoryFilter, searchTerm, pageSize]);

  const paginatedEvents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEvents.slice(start, start + pageSize);
  }, [filteredEvents, currentPage, pageSize]);

  // Poster validation & preview
  const handlePosterFile = async (file) => {
    setImageError("");
    if (!file) return;
    const check = await validateImageFile(file);
    if (!check.valid) {
      setImageError(check.error);
      return;
    }
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const uploadPoster = async () => {
    if (!imageFile) return form.image_url || "";
    const fileExt = imageFile.name.split(".").pop();
    const fileName = `${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)}.${fileExt}`;
    const filePath = `event-thumbnails/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("events")
      .upload(filePath, imageFile, {
        contentType: imageFile.type,
        cacheControl: "3600",
      });

    if (uploadError) {
      throw new Error("Poster upload failed: " + uploadError.message);
    }

    const { data } = supabase.storage.from("events").getPublicUrl(filePath);
    return data.publicUrl;
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditing(null);
    setImageFile(null);
    setImageError("");
    setIsDirty(false);
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview("");
  };

  const openCreate = () => {
    resetForm();
    setForm({ ...EMPTY_FORM, is_published: false });
    setDrawerOpen(true);
  };

  const openEdit = (ev) => {
    setEditing(ev);
    setForm({
      title: ev.title || "",
      subtitle: ev.subtitle || "",
      event_date: ev.event_date || "",
      event_time: ev.event_time || "",
      end_time: ev.end_time || "",
      location: ev.location || "",
      organizer: ev.organizer || "The Binary Bulletin",
      category: ev.category || "Campus-Wide",
      description: ev.description || "",
      rsvp_url: ev.rsvp_url || "",
      image_url: ev.image_url || "",
      is_published: ev.is_published !== false,
      is_featured: Boolean(ev.is_featured),
      status: ev.status || "Upcoming",
    });
    setImageFile(null);
    setImageError("");
    setIsDirty(false);
    setPreview(ev.image_url || "");
    setDrawerOpen(true);
  };

  const persistMetaLocal = (id, metaPatch) => {
    setLocalMeta((prev) => {
      const next = { ...prev, [id]: { ...(prev[id] || {}), ...metaPatch } };
      saveEventsMeta(next);
      return next;
    });
  };

  const handleSave = async (targetPublished) => {
    if (!form.title.trim() || !form.event_date) {
      showToast("error", "Event title and date are required.");
      return;
    }

    const nextPublished =
      targetPublished !== undefined ? targetPublished : Boolean(form.is_published);

    setSaving(true);
    try {
      const publicUrl = await uploadPoster();

      const corePayload = {
        title: form.title.trim(),
        event_date: form.event_date,
        event_time: form.event_time.trim() || null,
        location: form.location.trim() || null,
        description: form.description || null,
        image_url: publicUrl || null,
      };

      const fullPayload = {
        ...corePayload,
        subtitle: form.subtitle?.trim() || null,
        end_time: form.end_time.trim() || null,
        organizer: form.organizer.trim() || "The Binary Bulletin",
        category: form.category,
        rsvp_url: form.rsvp_url.trim() || null,
        is_published: nextPublished,
        is_featured: Boolean(form.is_featured),
        status: form.status,
      };

      let savedRow = null;
      const runMutation = async (payload) => {
        if (editing) {
          return supabase
            .from("events")
            .update(payload)
            .eq("id", editing.id)
            .select()
            .single();
        }
        return supabase.from("events").insert([payload]).select().single();
      };

      let res = await runMutation(fullPayload);
      if (res.error && /column .* does not exist/i.test(res.error.message || "")) {
        res = await runMutation(corePayload);
      }
      if (res.error) throw res.error;
      savedRow = res.data;

      if (savedRow?.id) {
        persistMetaLocal(savedRow.id, {
          end_time: fullPayload.end_time,
          organizer: fullPayload.organizer,
          category: fullPayload.category,
          rsvp_url: fullPayload.rsvp_url,
          is_published: fullPayload.is_published,
          is_featured: fullPayload.is_featured,
          status: fullPayload.status,
        });
      }

      await logActivity({
        action: `${editing ? "Updated" : "Created"} event "${form.title}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "event",
        entityId: savedRow?.id ? String(savedRow.id) : null,
      });

      showToast(
        "success",
        editing ? "Event updated." : "Campus event published."
      );
      setDrawerOpen(false);
      resetForm();
      await fetchEvents();
    } catch (err) {
      showToast("error", err.message || "Failed to save event.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFeatured = async (ev) => {
    const nextFeatured = !ev.is_featured;
    persistMetaLocal(ev.id, { is_featured: nextFeatured });

    const { error } = await supabase
      .from("events")
      .update({ is_featured: nextFeatured })
      .eq("id", ev.id);

    if (error && !/column .* does not exist/i.test(error.message || "")) {
      showToast("error", error.message);
      return;
    }

    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id ? { ...item, is_featured: nextFeatured } : item
      )
    );
    showToast(
      "success",
      nextFeatured
        ? `"${ev.title}" pinned as Featured Spotlight.`
        : `"${ev.title}" removed from Featured Spotlight.`
    );
  };

  const executeDelete = async (ids) => {
    if (!canDelete) {
      showToast("error", "Your role does not permit deleting events.");
      setDeleteTarget(null);
      return;
    }

    setDeleting(true);
    try {
      const targets = enrichedEvents.filter((ev) => ids.includes(ev.id));

      // Remove storage posters if hosted in Supabase Storage
      const pathsByBucket = {};
      targets.forEach((ev) => {
        const { bucket, path } = extractStorageLocation(ev.image_url);
        if (bucket && path) {
          if (!pathsByBucket[bucket]) pathsByBucket[bucket] = new Set();
          pathsByBucket[bucket].add(path);
        }
      });
      for (const [bucket, pathSet] of Object.entries(pathsByBucket)) {
        const paths = Array.from(pathSet);
        if (paths.length > 0) {
          await supabase.storage.from(bucket).remove(paths);
        }
      }

      const { data: deletedRows, error } = await supabase
        .from("events")
        .delete()
        .in("id", ids)
        .select("id");

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          "Delete blocked by Supabase RLS policy (0 rows affected)."
        );
      }

      await logActivity({
        action:
          ids.length === 1
            ? `Deleted event #${ids[0]}`
            : `Bulk deleted ${ids.length} campus events`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "event",
        entityId: String(ids[0]),
      });

      setEvents((prev) => prev.filter((e) => !ids.includes(e.id)));
      setSelectedIds((prev) => prev.filter((sid) => !ids.includes(sid)));
      if (editing && ids.includes(editing.id)) {
        setDrawerOpen(false);
        resetForm();
      }
      setDeleteTarget(null);
      showToast(
        "success",
        ids.length === 1
          ? "Event permanently deleted."
          : `${ids.length} events permanently deleted.`
      );
    } catch (err) {
      showToast("error", err.message || "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkAction = async (type) => {
    if (selectedIds.length === 0 || bulkUpdating) return;
    setBulkUpdating(true);

    try {
      const patch =
        type === "FEATURE" ? { is_featured: true } : { status: "Completed" };

      for (const id of selectedIds) {
        persistMetaLocal(id, patch);
        // eslint-disable-next-line no-await-in-loop
        await supabase.from("events").update(patch).eq("id", id);
      }

      setEvents((prev) =>
        prev.map((ev) => (selectedIds.includes(ev.id) ? { ...ev, ...patch } : ev))
      );
      showToast(
        "success",
        type === "FEATURE"
          ? `${selectedIds.length} event(s) pinned as Featured.`
          : `${selectedIds.length} event(s) marked Past / Completed.`
      );
      setSelectedIds([]);
    } catch (err) {
      showToast("error", err.message || "Bulk update failed.");
    } finally {
      setBulkUpdating(false);
    }
  };

  const openMediaPicker = async () => {
    setMediaPickerOpen(true);
    if (mediaAssets.length > 0) return;
    setLoadingMediaAssets(true);
    const { data } = await supabase
      .from("media")
      .select("id, title, file_name, file_url, thumbnail_url")
      .order("created_at", { ascending: false })
      .limit(24);
    setMediaAssets(data || []);
    setLoadingMediaAssets(false);
  };

  const allPageSelected =
    paginatedEvents.length > 0 &&
    paginatedEvents.every((ev) => selectedIds.includes(ev.id));

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedEvents.map((ev) => ev.id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-24">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[70] px-4 py-3 rounded-xl shadow-xl border backdrop-blur-md text-xs font-mono uppercase tracking-wider flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 ${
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

      {drawerOpen ? (
        /* ==================== EVENT STUDIO EDITOR VIEW ==================== */
        <div className="space-y-6">
          {/* Sticky Top Editor Bar */}
          <div className="sticky top-0 z-30 backdrop-blur-md bg-white/90 dark:bg-[#18181B]/90 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  resetForm();
                }}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-[#7A1324] transition-colors"
              >
                <ArrowLeft size={14} />
                BACK TO EVENTS
              </button>

              <span className="h-4 w-px bg-[#E2E8F0] dark:bg-neutral-700" />

              <span
                className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider ${
                  form.is_published
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                }`}
              >
                {form.is_published ? "PUBLISHED" : "DRAFT"}
              </span>

              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                {isDirty ? "• UNSAVED CHANGES" : "• ALL CHANGES SAVED"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewEventModal(true)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <Eye size={14} />
                PREVIEW
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <Save size={14} />
                SAVE DRAFT
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                {saving ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Send size={14} />
                )}
                PUBLISH EVENT
              </button>
            </div>
          </div>

          {/* Split-Pane Studio Grid (8 / 4) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Primary Writing Canvas */}
            <div className="lg:col-span-8 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-6 sm:p-8 space-y-6">
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  EVENT HEADLINE / TITLE *
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  placeholder="Enter campus event title..."
                  className="w-full text-3xl sm:text-4xl font-serif font-bold tracking-tight text-[#1A1A1A] dark:text-white bg-transparent border-0 border-b border-[#E2E8F0] dark:border-neutral-800 pb-3 focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  SUBTITLE / SUMMARY LEAD
                </label>
                <input
                  type="text"
                  value={form.subtitle || ""}
                  onChange={(e) => updateField("subtitle", e.target.value)}
                  placeholder="Short tagline or theme supporting the event headline..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 dark:bg-neutral-900/50 border border-[#E2E8F0] dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              {/* Cover / Poster Media Uploader (aspect-[4/3] + object-contain) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    EVENT POSTER / BANNER (AUTO-FIT)
                  </label>
                  <div className="flex items-center gap-3">
                    {preview && (
                      <button
                        type="button"
                        onClick={() => {
                          setImageFile(null);
                          setPreview("");
                          updateField("image_url", "");
                        }}
                        className="font-mono text-[10px] font-bold uppercase text-red-600 hover:underline"
                      >
                        REMOVE POSTER
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openMediaPicker}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 hover:underline"
                    >
                      <FolderOpen size={12} />
                      PICK FROM MEDIA LIBRARY
                    </button>
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingPoster(true);
                  }}
                  onDragLeave={() => setIsDraggingPoster(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingPoster(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      handlePosterFile(file);
                      setIsDirty(true);
                    }
                  }}
                  onClick={() => posterInputRef.current?.click()}
                  className={`aspect-[4/3] w-full max-h-[420px] rounded-xl border-2 border-dashed overflow-hidden cursor-pointer flex items-center justify-center transition-colors ${
                    isDraggingPoster
                      ? "border-[#7A1324] bg-[#7A1324]/5"
                      : "border-[#CBD5E1] dark:border-neutral-700 hover:border-[#7A1324] bg-[#F3F1EC] dark:bg-[#141416]"
                  }`}
                >
                  <input
                    ref={posterInputRef}
                    type="file"
                    accept={ACCEPTED_IMAGE_INPUT}
                    onChange={(e) => {
                      handlePosterFile(e.target.files?.[0]);
                      setIsDirty(true);
                    }}
                    className="hidden"
                  />
                  {preview ? (
                    <img
                      src={preview}
                      alt="Event poster preview"
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <div className="text-center p-6 space-y-2">
                      <CloudUpload size={28} className="mx-auto text-[#7A1324]" />
                      <p className="font-serif font-bold text-sm text-neutral-800 dark:text-neutral-200">
                        Drag &amp; drop event poster or click to upload
                      </p>
                      <p className="font-mono text-[10px] text-neutral-400 uppercase">
                        Displayed inside aspect-[4/3] matte frame with zero cropping
                      </p>
                    </div>
                  )}
                </div>
                {imageError && (
                  <p className="text-xs text-red-600 font-medium">{imageError}</p>
                )}
              </div>

              {/* Rich Content / Program Description */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                  EVENT PROGRAM &amp; COVERAGE DETAILS
                </label>
                <RichTextEditor
                  value={form.description || ""}
                  onChange={(val) => updateField("description", val)}
                  onOpenMediaPicker={openMediaPicker}
                  rows={14}
                />
              </div>
            </div>

            {/* Right / Sticky Settings & Metadata Sidebar */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 self-start space-y-5">
              {/* Schedule & Venue Card */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-5 space-y-4">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] border-b border-[#E2E8F0] dark:border-neutral-800 pb-2.5">
                  Schedule &amp; Venue
                </h3>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    EVENT DATE *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.event_date}
                    onChange={(e) => updateField("event_date", e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      START TIME
                    </label>
                    <input
                      type="text"
                      value={form.event_time}
                      onChange={(e) => updateField("event_time", e.target.value)}
                      placeholder="01:00 PM"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      END TIME
                    </label>
                    <input
                      type="text"
                      value={form.end_time}
                      onChange={(e) => updateField("end_time", e.target.value)}
                      placeholder="05:00 PM"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    VENUE / CAMPUS LOCATION
                  </label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => updateField("location", e.target.value)}
                    placeholder="e.g. AMACC Lipa Auditorium"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  />
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                    <Sparkles size={12} className="text-[#7A1324]" />
                    Pin as Featured Spotlight
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(form.is_featured)}
                    onChange={(e) => updateField("is_featured", e.target.checked)}
                    className="h-4 w-4 accent-[#7A1324] rounded"
                  />
                </label>
              </div>

              {/* Event Details & Registration Card */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-5 space-y-4">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] border-b border-[#E2E8F0] dark:border-neutral-800 pb-2.5">
                  Event Details &amp; Registration
                </h3>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    CATEGORY
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => updateField("category", e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    ORGANIZING DEPT / STUDENT ORG
                  </label>
                  <input
                    type="text"
                    value={form.organizer}
                    onChange={(e) => updateField("organizer", e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    REGISTRATION / RSVP URL
                  </label>
                  <div className="relative">
                    <LinkIcon
                      size={12}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                    />
                    <input
                      type="url"
                      placeholder="https://..."
                      value={form.rsvp_url}
                      onChange={(e) => updateField("rsvp_url", e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    PUBLICATION STATUS
                  </label>
                  <select
                    value={form.is_published ? "published" : "draft"}
                    onChange={(e) =>
                      updateField("is_published", e.target.value === "published")
                    }
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Standardized Top Page Header */}
          <AdminPageHeader
            section="EDITORIAL • CAMPUS ACTIVITIES & COVERAGE"
            title="CAMPUS EVENTS"
            subtitle="Schedule campus programs, manage featured event spotlights, coordinate press coverage, and update public event listings."
            actions={
              <>
                <Link to="/admin-panel/calendar" className={ADMIN_SECONDARY_BTN_CLASS}>
                  <Calendar size={14} />
                  VIEW CALENDAR
                </Link>
                <button
                  type="button"
                  onClick={openCreate}
                  className={ADMIN_PRIMARY_BTN_CLASS}
                >
                  <Plus size={14} />
                  NEW EVENT
                </button>
              </>
            }
          />

      {/* 4-Card Glassmorphic KPI Strip */}
      <AdminKpiGrid columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          index={0}
          label="TOTAL EVENTS"
          value={kpiStats.total}
          sub="All scheduled listings"
          icon={Calendar}
          active={statusFilter === "ALL"}
          onClick={() => setStatusFilter("ALL")}
        />
        <AdminKpiCard
          index={1}
          label="UPCOMING"
          value={kpiStats.upcoming}
          sub="Scheduled ahead"
          icon={Clock}
          active={statusFilter === "UPCOMING"}
          onClick={() => setStatusFilter("UPCOMING")}
        />
        <AdminKpiCard
          index={2}
          label="FEATURED SPOTLIGHT"
          value={kpiStats.featured}
          sub="Pinned campus highlights"
          icon={Star}
          active={statusFilter === "FEATURED"}
          onClick={() => setStatusFilter("FEATURED")}
        />
        <AdminKpiCard
          index={3}
          label="PAST / COMPLETED"
          value={kpiStats.completed}
          sub="Concluded engagements"
          icon={Archive}
          active={statusFilter === "COMPLETED"}
          onClick={() => setStatusFilter("COMPLETED")}
        />
      </AdminKpiGrid>

      {/* Frosted Filter, Search & View Toolbar */}
      <div className="backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "ALL", label: "ALL EVENTS" },
            { id: "UPCOMING", label: "UPCOMING" },
            { id: "ONGOING", label: "ONGOING" },
            { id: "COMPLETED", label: "COMPLETED" },
            { id: "FEATURED", label: "FEATURED" },
          ].map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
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
        </div>

        {/* Category + Search + Select All + View Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by event category"
            className="px-3 py-2 text-xs font-mono uppercase tracking-wider bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-700 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
          >
            <option value="ALL">ALL CATEGORIES</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c.toUpperCase()}>
                {c.toUpperCase()}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-56">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title, venue, org..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1324]"
            />
          </div>

          <button
            type="button"
            onClick={toggleSelectAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 transition-colors"
          >
            {allPageSelected ? (
              <CheckSquare size={14} className="text-[#7A1324]" />
            ) : (
              <Square size={14} className="text-neutral-400" />
            )}
            SELECT ALL
          </button>

          <div className="inline-flex rounded-lg border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              title="Grid View"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === "grid"
                  ? "bg-[#7A1324] text-white"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              title="Table View"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === "table"
                  ? "bg-[#7A1324] text-white"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Events Grid / Table */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#7A1324]" />
          <span className="font-mono text-[11px] uppercase tracking-widest text-neutral-400">
            Loading campus events...
          </span>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 text-center space-y-2">
          <Calendar className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700" />
          <p className="font-serif text-lg font-bold text-neutral-800 dark:text-neutral-200">
            No campus events match your filter
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Create a new event or reset the active filter pills.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {paginatedEvents.map((ev) => {
                const isSelected = selectedIds.includes(ev.id);
                const status = resolveEventStatus(ev);

                return (
                  <div
                    key={ev.id}
                    className={`group bg-white dark:bg-[#18181B] border rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 ${
                      isSelected
                        ? "ring-2 ring-[#7A1324] border-[#7A1324]"
                        : "border-[#E2E8F0] dark:border-neutral-800 hover:border-[#7A1324]/50"
                    }`}
                  >
                    <div>
                      {/* Fixed aspect-[4/3] matte poster frame */}
                      <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800 overflow-hidden relative">
                        {ev.image_url ? (
                          <img
                            src={ev.image_url}
                            alt={ev.title}
                            loading="lazy"
                            className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-neutral-400">
                            <ImageIcon size={24} strokeWidth={1.5} />
                            <span className="font-mono text-[10px] uppercase tracking-wider">
                              No Poster
                            </span>
                          </div>
                        )}

                        {isSelected && (
                          <div className="absolute inset-0 bg-[#7A1324]/10 pointer-events-none" />
                        )}

                        {/* Top-left multi-select checkbox */}
                        <button
                          type="button"
                          onClick={() => toggleSelectOne(ev.id)}
                          aria-label={`Select ${ev.title}`}
                          className={`absolute top-2.5 left-2.5 z-10 w-5 h-5 rounded flex items-center justify-center border transition-opacity shadow-sm ${
                            isSelected
                              ? "opacity-100 bg-[#7A1324] border-[#7A1324] text-white"
                              : selectedIds.length > 0
                                ? "opacity-100 bg-white/95 border-slate-400 text-transparent hover:border-[#7A1324]"
                                : "opacity-0 group-hover:opacity-100 bg-white/95 border-slate-400 text-transparent hover:border-[#7A1324]"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </button>

                        {/* Top-right Space Mono status pill */}
                        <div className="absolute top-2.5 right-2.5 z-10">
                          {ev.is_featured ? (
                            <span className="px-2 py-0.5 rounded bg-[#7A1324] text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                              FEATURED
                            </span>
                          ) : status === "UPCOMING" ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                              UPCOMING
                            </span>
                          ) : status === "ONGOING" ? (
                            <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                              ONGOING
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-600 text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                              PAST
                            </span>
                          )}
                        </div>

                        {/* Bottom-left Space Mono date chip */}
                        <div className="absolute bottom-2.5 left-2.5 z-10">
                          <span className="px-2 py-0.5 rounded bg-white/95 dark:bg-[#18181B]/95 border border-[#E2E8F0] dark:border-neutral-700 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 shadow-sm">
                            {formatDateChip(ev.event_date)}
                          </span>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-4 space-y-2">
                        <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-white line-clamp-2 leading-snug min-h-[3.25rem]">
                          {ev.title}
                        </h3>

                        <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider flex items-center gap-1.5 truncate">
                          <Clock size={11} className="text-[#7A1324] shrink-0" />
                          <span className="truncate">
                            {ev.event_time || "TBD"} •{" "}
                            {ev.location || "Campus Venue"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 font-mono text-[9px] font-bold uppercase text-neutral-600 dark:text-neutral-300 truncate max-w-[160px]">
                            {ev.organizer || "The Binary Bulletin"}
                          </span>
                          <span className="font-mono text-[9px] uppercase text-neutral-400">
                            {ev.category}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Fixed-Height Footer */}
                    <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-neutral-800 bg-slate-50/50 dark:bg-neutral-900/30 flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(ev)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
                          ev.is_featured
                            ? "bg-[#7A1324]/10 text-[#7A1324] dark:bg-[#7A1324]/30 dark:text-rose-300"
                            : "text-neutral-500 hover:text-[#7A1324]"
                        }`}
                      >
                        <Star
                          size={12}
                          className={ev.is_featured ? "fill-current" : ""}
                        />
                        FEATURE
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 hover:text-[#7A1324] transition-colors"
                        >
                          <Edit3 size={11} />
                          EDIT
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                ids: [ev.id],
                                label: ev.title,
                              })
                            }
                            className="p-1.5 rounded text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            title="Delete event"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Table View */
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                      <th className="py-3 px-4 w-10">
                        <button
                          type="button"
                          onClick={toggleSelectAll}
                          className="text-neutral-400 hover:text-[#7A1324]"
                        >
                          {allPageSelected ? (
                            <CheckSquare size={15} className="text-[#7A1324]" />
                          ) : (
                            <Square size={15} />
                          )}
                        </button>
                      </th>
                      <th className="py-3 px-4">EVENT</th>
                      <th className="py-3 px-4">DATE &amp; TIME</th>
                      <th className="py-3 px-4">VENUE</th>
                      <th className="py-3 px-4">STATUS</th>
                      <th className="py-3 px-4 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-neutral-800 text-xs">
                    {paginatedEvents.map((ev) => {
                      const isSelected = selectedIds.includes(ev.id);
                      const status = resolveEventStatus(ev);
                      return (
                        <tr
                          key={ev.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-neutral-800/40"
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => toggleSelectOne(ev.id)}
                              className="text-neutral-400 hover:text-[#7A1324]"
                            >
                              {isSelected ? (
                                <CheckSquare
                                  size={15}
                                  className="text-[#7A1324]"
                                />
                              ) : (
                                <Square size={15} />
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-9 rounded bg-[#F3F1EC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-700 overflow-hidden shrink-0">
                                {ev.image_url ? (
                                  <img
                                    src={ev.image_url}
                                    alt={ev.title}
                                    className="w-full h-full object-contain p-0.5"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                    <ImageIcon size={14} />
                                  </div>
                                )}
                              </div>
                              <div>
                                <p className="font-serif font-bold text-sm text-neutral-900 dark:text-white">
                                  {ev.title}
                                </p>
                                <p className="font-mono text-[10px] text-neutral-400">
                                  {ev.organizer} • {ev.category}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                            {formatDateChip(ev.event_date)} •{" "}
                            {ev.event_time || "TBD"}
                          </td>
                          <td className="py-3 px-4 text-neutral-600 dark:text-neutral-300">
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={12} className="text-neutral-400" />
                              {ev.location || "Campus"}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold uppercase ${
                                ev.is_featured
                                  ? "bg-[#7A1324] text-white"
                                  : status === "UPCOMING"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-slate-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
                              }`}
                            >
                              {ev.is_featured ? "FEATURED" : status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEdit(ev)}
                                className="p-1.5 rounded text-neutral-500 hover:text-[#7A1324]"
                                title="Edit"
                              >
                                <Edit3 size={14} />
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      ids: [ev.id],
                                      label: ev.title,
                                    })
                                  }
                                  className="p-1.5 rounded text-neutral-500 hover:text-red-600"
                                  title="Delete"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Reusable Pagination Bar */}
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden">
            <AdminPagination
              currentPage={currentPage}
              totalItems={filteredEvents.length}
              pageSize={pageSize}
              pageSizeOptions={[8, 12, 24]}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="EVENTS"
              className="border-t-0"
            />
          </div>
        </div>
      )}

      {/* Floating Dark Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-3 rounded-2xl bg-[#18181B]/95 text-white border border-white/15 shadow-2xl backdrop-blur-md flex flex-wrap items-center gap-2.5 animate-in fade-in slide-in-from-bottom-4">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider px-2 text-rose-300">
            {selectedIds.length} EVENTS SELECTED
          </span>
          <div className="h-4 w-px bg-white/15" />
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleBulkAction("FEATURE")}
            className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-[#7A1324] hover:bg-[#5E0E1B] text-white transition-colors"
          >
            SET FEATURED
          </button>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleBulkAction("ARCHIVE")}
            className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 transition-colors"
          >
            ARCHIVE / PAST
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({
                  ids: selectedIds,
                  label: `${selectedIds.length} selected campus events`,
                })
              }
              className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              DELETE SELECTED
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase text-neutral-400 hover:text-white"
          >
            CLEAR
          </button>
        </div>
      )}
        </>
      )}

      {/* Event Preview Modal */}
      <AdminModal
        isOpen={previewEventModal}
        onClose={() => setPreviewEventModal(false)}
        eyebrow="LIVE EDITORIAL PREVIEW"
        badge={!editing?.id || !form.is_published ? "UNSAVED DRAFT" : "PUBLISHED EVENT"}
        title={form.title || "Untitled Campus Event"}
        maxWidth="max-w-5xl"
        zIndex="z-[70]"
        footer={
          <button
            type="button"
            onClick={() => setPreviewEventModal(false)}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            BACK TO EDITOR
          </button>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl overflow-hidden flex items-center justify-center">
              {preview || form.image_url ? (
                <img
                  src={preview || form.image_url}
                  alt={form.title}
                  className="w-full h-full object-contain p-2"
                />
              ) : (
                <div className="text-center space-y-1 text-neutral-400 p-4">
                  <ImageIcon size={24} className="mx-auto" />
                  <span className="block font-mono text-[10px] uppercase tracking-wider">
                    No Poster Uploaded
                  </span>
                </div>
              )}
            </div>
            <div className="rounded-xl bg-slate-50/90 dark:bg-neutral-900/70 border border-[#E2E8F0] dark:border-white/10 p-4 grid grid-cols-2 gap-3 font-mono text-[10px] uppercase tracking-wider">
              <div>
                <span className="block text-neutral-400 mb-0.5">CATEGORY</span>
                <span className="font-bold text-[#7A1324] dark:text-rose-400">
                  {form.category || "Campus-Wide"}
                </span>
              </div>
              <div>
                <span className="block text-neutral-400 mb-0.5">STATUS</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-200">
                  {form.is_published ? "PUBLISHED" : "DRAFT"}
                </span>
              </div>
              <div>
                <span className="block text-neutral-400 mb-0.5">DATE &amp; TIME</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-200">
                  {formatDateChip(form.event_date)} • {form.event_time || "TBD"}
                  {form.end_time ? ` – ${form.end_time}` : ""}
                </span>
              </div>
              <div>
                <span className="block text-neutral-400 mb-0.5">VENUE</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate block">
                  {form.location || "Campus Venue"}
                </span>
              </div>
              <div className="col-span-2">
                <span className="block text-neutral-400 mb-0.5">ORGANIZER</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-200">
                  {form.organizer || "The Binary Bulletin"}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#FAF9F6] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl p-6 space-y-4">
            <div className="border-b border-[#E5E2DC] dark:border-white/10 pb-4 space-y-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                {form.category}
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#1A1A1A] dark:text-white leading-tight">
                {form.title || "Untitled Event"}
              </h2>
              {form.subtitle && (
                <p className="text-base text-neutral-600 dark:text-neutral-400 font-serif italic">
                  {form.subtitle}
                </p>
              )}
            </div>
            {/<[a-z][\s\S]*>/i.test(form.description || "") ? (
              <div
                className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{
                  __html: form.description,
                }}
              />
            ) : (
              <div className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 whitespace-pre-line">
                {form.description || "No event program details added yet."}
              </div>
            )}
          </div>
        </div>
      </AdminModal>

      {/* Media Library Picker Modal */}
      {mediaPickerOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
                Select Poster from Media Library
              </h3>
              <button
                type="button"
                onClick={() => setMediaPickerOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {loadingMediaAssets ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="animate-spin text-[#7A1324]" />
                </div>
              ) : mediaAssets.length === 0 ? (
                <p className="text-center text-sm text-neutral-400 py-10">
                  No assets found in Media Library.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {mediaAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setForm((f) => ({ ...f, image_url: asset.file_url }));
                        setPreview(asset.file_url);
                        setMediaPickerOpen(false);
                      }}
                      className="group rounded-xl border border-[#E2E8F0] dark:border-neutral-700 overflow-hidden hover:border-[#7A1324] text-left"
                    >
                      <div className="aspect-[4/3] bg-[#F3F1EC] dark:bg-[#141416]">
                        <img
                          src={asset.thumbnail_url || asset.file_url}
                          alt={asset.title || asset.file_name}
                          className="w-full h-full object-contain p-1.5"
                        />
                      </div>
                      <p className="p-2 text-[11px] font-medium truncate text-neutral-700 dark:text-neutral-200">
                        {asset.title || asset.file_name}
                      </p>
                    </button>
                  ))}
                </div>
              )}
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
                  Delete Campus Event?
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                  Are you sure you want to permanently delete{" "}
                  <strong className="text-neutral-900 dark:text-white">
                    {deleteTarget.label}
                  </strong>
                  ? This action cannot be undone.
                </p>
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
              <button
                type="button"
                disabled={deleting}
                onClick={() => executeDelete(deleteTarget.ids)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                {deleting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                CONFIRM DELETE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
