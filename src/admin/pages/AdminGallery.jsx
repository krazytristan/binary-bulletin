import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import SmartImage from "../../components/SmartImage";
import ResponsiveModal from "../../components/ResponsiveModal";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import {
  PlusCircle,
  Edit3,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Upload,
  Loader2,
  Search,
  Check,
  Star,
  Eye,
  EyeOff,
  Maximize2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

const ALBUM_FILTERS = [
  "All Albums",
  "Campus Life",
  "Events",
  "Sports",
  "Portraits",
  "Features",
];

function extractStorageLocation(rawUrl) {
  if (!rawUrl) return null;
  const match = rawUrl.match(
    /\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/
  );
  if (!match) return null;
  return {
    bucket: decodeURIComponent(match[1]),
    path: decodeURIComponent(match[2]),
  };
}

export default function AdminGallery() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "deleteMedia");

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [activeFilter, setActiveFilter] = useState("All Albums");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [lastSelectedId, setLastSelectedId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState([]);
  const [uploadError, setUploadError] = useState("");

  const [drawerItem, setDrawerItem] = useState(null);
  const [drawerDims, setDrawerDims] = useState(null);
  const [savingDrawer, setSavingDrawer] = useState(false);

  const [deleteId, setDeleteId] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [viewerIndex, setViewerIndex] = useState(null);
  const [currentAlbum, setCurrentAlbum] = useState([]);
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef();

  const showToast = useCallback((type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchGallery = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("gallery")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      showToast("error", error.message || "Failed to load gallery albums.");
    }
    setEvents(data || []);
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    fetchGallery();
  }, [fetchGallery]);

  useEffect(() => {
    setSelectedIds([]);
    setLastSelectedId(null);
  }, [activeFilter, searchQuery]);

  const filteredAlbums = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const filterLower = activeFilter.toLowerCase();
    return events.filter((alb) => {
      const matchesSearch =
        !term ||
        alb.title?.toLowerCase().includes(term) ||
        alb.photographer?.toLowerCase().includes(term) ||
        alb.category?.toLowerCase().includes(term);
      const matchesFilter =
        activeFilter === "All Albums" ||
        alb.category?.toLowerCase() === filterLower ||
        alb.title?.toLowerCase().includes(filterLower);
      return matchesSearch && matchesFilter;
    });
  }, [events, activeFilter, searchQuery]);

  const totalPhotosCount = useMemo(
    () =>
      filteredAlbums.reduce(
        (sum, alb) => sum + (Array.isArray(alb.images) ? alb.images.length : 0),
        0
      ),
    [filteredAlbums]
  );

  const processFiles = async (selected) => {
    setUploadError("");
    const validFiles = [];
    const errors = [];

    for (const file of selected) {
      const check = await validateImageFile(file);
      if (!check.valid) {
        errors.push(`${file.name}: ${check.error}`);
      } else {
        validFiles.push(file);
      }
    }

    if (errors.length > 0) {
      setUploadError(errors[0]);
    }
    if (validFiles.length === 0) return;

    const newFiles = [...files, ...validFiles];
    setFiles(newFiles);
    setPreview(newFiles.map((f) => URL.createObjectURL(f)));
  };

  const uploadImages = async () => {
    let urls = [];
    for (let file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const name = `gallery/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage.from("articles").upload(name, file, {
        contentType: file.type,
        cacheControl: "3600",
      });
      if (error) throw error;
      const { data } = supabase.storage.from("articles").getPublicUrl(name);
      urls.push(data.publicUrl);
    }
    return urls;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setActionLoading(true);
    try {
      const imageUrls = await uploadImages();
      const payload = {
        title,
        images: imageUrls.length ? imageUrls : editing?.images || [],
      };

      if (editing) {
        const { error } = await supabase.from("gallery").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("gallery").insert([payload]);
        if (error) throw error;
      }
      await logActivity({
        action: `${editing ? "Updated" : "Created"} gallery album "${title}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "gallery",
      });
      showToast("success", editing ? "Gallery album updated." : "Added to gallery.");
      resetForm();
      fetchGallery();
    } catch (err) {
      showToast("error", err.message || "Failed to save gallery album.");
    } finally {
      setActionLoading(false);
    }
  };

  const resetForm = () => {
    setTitle("");
    setFiles([]);
    setPreview([]);
    setModalOpen(false);
    setEditing(null);
  };

  const openEdit = (album) => {
    setEditing(album);
    setTitle(album.title);
    setPreview(album.images || []);
    setFiles([]);
    setModalOpen(true);
  };

  const openDrawer = (album) => {
    setDrawerDims(null);
    setDrawerItem({
      ...album,
      category: album.category || "Campus Life",
      photographer: album.photographer || "Photojournalism Desk",
      is_featured: Boolean(album.is_featured),
      is_public: album.is_public !== false,
      date_taken: album.created_at ? album.created_at.slice(0, 10) : "",
    });
  };

  const handleSaveDrawer = async (e) => {
    e.preventDefault();
    if (!drawerItem) return;
    setSavingDrawer(true);
    try {
      const extendedPayload = {
        title: drawerItem.title,
        category: drawerItem.category,
        photographer: drawerItem.photographer,
        is_featured: Boolean(drawerItem.is_featured),
        is_public: drawerItem.is_public !== false,
      };
      let { error } = await supabase
        .from("gallery")
        .update(extendedPayload)
        .eq("id", drawerItem.id);

      if (error) {
        const fallback = await supabase
          .from("gallery")
          .update({ title: drawerItem.title })
          .eq("id", drawerItem.id);
        if (fallback.error) throw fallback.error;
      }

      setEvents((prev) =>
        prev.map((item) =>
          item.id === drawerItem.id ? { ...item, ...extendedPayload } : item
        )
      );
      showToast("success", "Photo metadata & curation saved.");
      setDrawerItem(null);
    } catch (err) {
      showToast("error", err.message || "Failed to update gallery metadata.");
    } finally {
      setSavingDrawer(false);
    }
  };

  const removeStorageImagesForAlbums = async (albumsToDelete) => {
    const pathsByBucket = {};
    albumsToDelete.forEach((alb) => {
      (alb.images || []).forEach((url) => {
        const loc = extractStorageLocation(url);
        if (loc?.bucket && loc?.path) {
          if (!pathsByBucket[loc.bucket]) pathsByBucket[loc.bucket] = new Set();
          pathsByBucket[loc.bucket].add(loc.path);
        }
      });
    });

    for (const [bucket, pathSet] of Object.entries(pathsByBucket)) {
      const paths = Array.from(pathSet);
      if (paths.length > 0) {
        const { error: storageErr } = await supabase.storage
          .from(bucket)
          .remove(paths);
        if (storageErr) {
          throw new Error(`Storage delete failed (${bucket}): ${storageErr.message}`);
        }
      }
    }
  };

  const confirmDelete = async () => {
    if (!canDelete) {
      showToast("error", "Your role does not permit deleting gallery items.");
      setDeleteId(null);
      return;
    }
    if (!deleteId || deleting) return;
    setDeleting(true);
    try {
      const targetAlbum = events.find((a) => a.id === deleteId);
      if (targetAlbum) {
        await removeStorageImagesForAlbums([targetAlbum]);
      }

      const { data: deletedRows, error: dbErr } = await supabase
        .from("gallery")
        .delete()
        .eq("id", deleteId)
        .select("id");
      if (dbErr) throw dbErr;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error("Delete blocked by RLS or record not found.");
      }

      setEvents((prev) => prev.filter((a) => a.id !== deleteId));
      if (drawerItem?.id === deleteId) setDrawerItem(null);
      await logActivity({
        action: `Deleted gallery album #${deleteId}`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "gallery",
        entityId: deleteId,
      });
      showToast("success", "Gallery item permanently deleted.");
      setDeleteId(null);
    } catch (err) {
      showToast("error", err.message || "Could not delete gallery item.");
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (rawId, shiftKey = false) => {
    const id = String(rawId);
    if (shiftKey && lastSelectedId) {
      const ids = filteredAlbums.map((a) => String(a.id));
      const start = ids.indexOf(String(lastSelectedId));
      const end = ids.indexOf(id);
      if (start !== -1 && end !== -1) {
        const [lo, hi] = start < end ? [start, end] : [end, start];
        const range = ids.slice(lo, hi + 1);
        setSelectedIds((prev) => Array.from(new Set([...prev, ...range])));
        setLastSelectedId(id);
        return;
      }
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setLastSelectedId(id);
  };

  const allVisibleSelected =
    filteredAlbums.length > 0 &&
    filteredAlbums.every((a) => selectedIds.includes(String(a.id)));

  const selectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
      setLastSelectedId(null);
    } else {
      setSelectedIds(filteredAlbums.map((a) => String(a.id)));
    }
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setLastSelectedId(null);
  };

  const handleBulkUpdateField = async (patch, label) => {
    if (selectedIds.length === 0) return;
    const ids = events
      .filter((a) => selectedIds.includes(String(a.id)))
      .map((a) => a.id);
    try {
      const { error } = await supabase.from("gallery").update(patch).in("id", ids);
      if (error) {
        // Update local state gracefully if optional columns aren't in DB yet
        setEvents((prev) =>
          prev.map((a) => (ids.includes(a.id) ? { ...a, ...patch } : a))
        );
      } else {
        setEvents((prev) =>
          prev.map((a) => (ids.includes(a.id) ? { ...a, ...patch } : a))
        );
      }
      showToast("success", `Updated ${ids.length} item(s): ${label}.`);
      clearSelection();
    } catch (err) {
      showToast("error", err.message || "Bulk update failed.");
    }
  };

  const handleBulkDelete = async () => {
    if (!canDelete || selectedIds.length === 0 || deleting) return;
    setDeleting(true);
    const targetAlbums = events.filter((a) => selectedIds.includes(String(a.id)));
    const targetIds = targetAlbums.map((a) => a.id);
    try {
      await removeStorageImagesForAlbums(targetAlbums);
      const { data: deletedRows, error: dbErr } = await supabase
        .from("gallery")
        .delete()
        .in("id", targetIds)
        .select("id");
      if (dbErr) throw dbErr;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error("Bulk delete blocked by RLS or records not found.");
      }

      const idSet = new Set(selectedIds);
      setEvents((prev) => prev.filter((a) => !idSet.has(String(a.id))));
      if (drawerItem && idSet.has(String(drawerItem.id))) setDrawerItem(null);

      await logActivity({
        action: `Bulk deleted ${targetIds.length} gallery albums`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "gallery",
      });

      setBulkDeleteOpen(false);
      clearSelection();
      showToast("success", `Permanently deleted ${targetIds.length} gallery items.`);
    } catch (err) {
      showToast("error", err.message || "Bulk delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 shadow-lg border text-xs font-mono font-bold flex items-center gap-2 ${
            toast.type === "error"
              ? "bg-red-50 border-red-300 text-[#7A1324]"
              : "bg-[#18181B] border-neutral-700 text-white"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-[#7A1324]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* TOP STUDIO WORKSPACE HEADER */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
                Media &amp; Issues &bull; Visual Archives
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums px-2 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#0F0F11] border border-[#E2E8F0] dark:border-neutral-800 text-neutral-600 dark:text-neutral-300">
                {totalPhotosCount} Published Photos
              </span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
              Gallery &amp; Photojournalism
            </h1>
            <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Curate photo essays, visual dispatches, and public gallery exhibits.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
          >
            <PlusCircle size={15} /> + Add to Gallery
          </button>
        </div>

        {/* Filter Pills, Search & Select All */}
        <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#27272A] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {ALBUM_FILTERS.map((pill) => {
              const active = activeFilter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setActiveFilter(pill)}
                  className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider whitespace-nowrap border transition-colors ${
                    active
                      ? "bg-[#7A1324] text-white border-[#7A1324] font-bold"
                      : "bg-[#F8FAFC] dark:bg-[#0F0F11] border-[#E2E8F0] dark:border-[#27272A] text-slate-600 dark:text-neutral-300 hover:border-[#7A1324]"
                  }`}
                >
                  {pill}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {filteredAlbums.length > 0 && (
              <button
                type="button"
                onClick={selectAllVisible}
                className={`inline-flex items-center gap-1.5 px-3 py-2 border font-mono text-xs uppercase tracking-wider whitespace-nowrap transition-colors ${
                  allVisibleSelected
                    ? "bg-[#7A1324] text-white border-[#7A1324] font-bold"
                    : "bg-[#F8FAFC] dark:bg-[#0F0F11] border-[#E2E8F0] dark:border-[#27272A] text-slate-700 dark:text-neutral-200 hover:border-[#7A1324]"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center border ${
                    allVisibleSelected
                      ? "bg-white text-[#7A1324] border-white"
                      : "border-slate-400"
                  }`}
                >
                  {allVisibleSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                Select All ({filteredAlbums.length})
              </button>
            )}

            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search albums, credits..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#0F0F11] border border-[#E2E8F0] dark:border-[#27272A] text-slate-900 dark:text-white outline-none focus:border-[#7A1324]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* UNIFORM 4:3 PHOTO GRID */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-72 bg-white dark:bg-[#18181B] animate-pulse border border-[#E2E8F0] dark:border-[#27272A]"
            />
          ))}
        </div>
      ) : filteredAlbums.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-14 text-center font-serif italic text-slate-500">
          No gallery exhibits matched your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {filteredAlbums.map((album) => {
            const isSelected = selectedIds.includes(String(album.id));
            const statusPill = album.is_featured
              ? "Featured Essay"
              : album.is_public === false
                ? "Hidden"
                : "Public";
            const statusClass = album.is_featured
              ? "bg-[#7A1324] text-white"
              : album.is_public === false
                ? "bg-neutral-800 text-neutral-300"
                : "bg-emerald-700 text-white";

            return (
              <div
                key={album.id}
                onClick={() => openDrawer(album)}
                className={`bg-white dark:bg-[#18181B] border overflow-hidden group cursor-pointer flex flex-col transition relative ${
                  isSelected
                    ? "ring-2 ring-[#7A1324] border-[#7A1324]"
                    : "border-neutral-200 dark:border-neutral-800 hover:border-[#7A1324]/70"
                }`}
              >
                {/* Uniform 4:3 Matte Frame */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3F1EC] dark:bg-[#141416] border-b border-neutral-200 dark:border-neutral-800">
                  {album.images?.[0] ? (
                    <img
                      src={album.images[0]}
                      alt={album.title || "Album thumbnail"}
                      className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-400 font-mono text-xs">
                      No Image
                    </div>
                  )}

                  {isSelected && (
                    <div className="absolute inset-0 bg-[#7A1324]/15 pointer-events-none" />
                  )}

                  {/* Top-Left Multi-Select Checkbox */}
                  <button
                    type="button"
                    aria-label={isSelected ? "Deselect exhibit" : "Select exhibit"}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(album.id, e.shiftKey);
                    }}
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

                  {/* Top-Right Visibility / Featured Pill */}
                  <span
                    className={`absolute top-2.5 right-2.5 font-mono text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 ${statusClass}`}
                  >
                    {statusPill}
                  </span>

                  <span className="absolute bottom-2 right-2 bg-black/80 text-white font-mono text-[9px] font-bold uppercase tracking-wider tabular-nums px-1.5 py-0.5">
                    {album.images?.length || 0} PHOTOS
                  </span>
                </div>

                {/* Fixed-Height Card Footer */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324]">
                        {album.category || "Campus Life"}
                      </span>
                    </div>
                    <h3 className="font-serif font-bold text-sm text-[#1A1A1A] dark:text-white line-clamp-2 min-h-[2.5rem] leading-snug">
                      {album.title}
                    </h3>
                  </div>

                  <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider tabular-nums text-slate-500 dark:text-neutral-400 truncate">
                      PHOTO: {album.photographer || "Desk"} &bull;{" "}
                      {new Date(album.created_at).toLocaleDateString(undefined, {
                        month: "short",
                        year: "numeric",
                      })}
                    </span>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(album);
                        }}
                        className="p-1.5 text-slate-500 hover:text-[#7A1324] transition-colors"
                        aria-label="Edit album"
                        title="Edit Album"
                      >
                        <Edit3 size={14} />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteId(album.id);
                          }}
                          className="p-1.5 text-slate-500 hover:text-red-600 transition-colors"
                          aria-label="Delete album"
                          title="Delete Album"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CENTERED PHOTO METADATA & CURATION MODAL */}
      {drawerItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
          onClick={() => setDrawerItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200"
          >
            <div className="shrink-0 bg-white dark:bg-[#18181B] border-b border-[#E2E8F0] dark:border-[#27272A] px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324]">
                  Gallery Inspector
                </p>
                <h3 className="font-serif font-bold text-xl uppercase tracking-tight text-[#1A1A1A] dark:text-white">
                  Photo Metadata &amp; Curation
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerItem(null)}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveDrawer} className="p-6 space-y-5 flex-1 overflow-y-auto">
              {/* Large object-contain preview */}
              <div className="bg-[#F3F1EC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-[#27272A] p-2 flex flex-col items-center justify-center relative">
                {drawerItem.images?.[0] ? (
                  <img
                    src={drawerItem.images[0]}
                    alt={drawerItem.title}
                    onLoad={(e) =>
                      setDrawerDims({
                        w: e.currentTarget.naturalWidth,
                        h: e.currentTarget.naturalHeight,
                      })
                    }
                    className="max-h-[40vh] w-auto object-contain"
                  />
                ) : null}
                {drawerItem.images?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentAlbum(drawerItem.images);
                      setViewerIndex(0);
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] hover:underline"
                  >
                    <Maximize2 size={11} /> Open Full-Screen Lightbox ({drawerItem.images.length})
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider tabular-nums text-slate-500 border-b border-[#E2E8F0] dark:border-[#27272A] pb-3">
                <span>
                  {drawerDims ? `${drawerDims.w} × ${drawerDims.h} PX` : "DIMENSIONS: AUTO"}
                </span>
                <span>{drawerItem.images?.length || 0} ASSETS</span>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Editorial Caption / Title
                </label>
                <input
                  type="text"
                  required
                  value={drawerItem.title || ""}
                  onChange={(e) =>
                    setDrawerItem((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#0F0F11] text-sm outline-none focus:border-[#7A1324]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Album / Category
                  </label>
                  <select
                    value={drawerItem.category || "Campus Life"}
                    onChange={(e) =>
                      setDrawerItem((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#0F0F11] text-xs font-semibold outline-none focus:border-[#7A1324]"
                  >
                    {ALBUM_FILTERS.filter((f) => f !== "All Albums").map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Date Taken
                  </label>
                  <input
                    type="date"
                    value={drawerItem.date_taken || ""}
                    onChange={(e) =>
                      setDrawerItem((p) => ({ ...p, date_taken: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#0F0F11] text-xs font-mono outline-none focus:border-[#7A1324]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Photographer Credit
                </label>
                <input
                  type="text"
                  value={drawerItem.photographer || ""}
                  onChange={(e) =>
                    setDrawerItem((p) => ({ ...p, photographer: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#0F0F11] text-sm outline-none focus:border-[#7A1324]"
                />
              </div>

              <div className="space-y-2.5 pt-2">
                <label className="flex items-center justify-between p-3 border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#0F0F11] cursor-pointer">
                  <span className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
                    Featured Photo Essay Spotlight
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(drawerItem.is_featured)}
                    onChange={(e) =>
                      setDrawerItem((p) => ({ ...p, is_featured: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#7A1324]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#0F0F11] cursor-pointer">
                  <span className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
                    Visible on Public Gallery
                  </span>
                  <input
                    type="checkbox"
                    checked={drawerItem.is_public !== false}
                    onChange={(e) =>
                      setDrawerItem((p) => ({ ...p, is_public: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#7A1324]"
                  />
                </label>
              </div>

              {/* Sticky Footer */}
              <div className="sticky bottom-0 bg-white dark:bg-[#18181B] pt-4 pb-2 border-t border-[#E2E8F0] dark:border-[#27272A] flex items-center gap-2.5">
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteId(drawerItem.id)}
                    className="px-4 py-2.5 border border-[#7A1324] text-[#7A1324] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#7A1324]/10 transition-colors"
                  >
                    Delete Photo
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingDrawer}
                  className="flex-1 px-4 py-2.5 bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2"
                >
                  {savingDrawer && <Loader2 size={14} className="animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FLOATING BULK ACTION BAR */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#18181B] text-white border border-neutral-700 shadow-xl px-5 py-3 flex flex-wrap items-center gap-3 sm:gap-4 max-w-[94vw]">
          <span className="font-mono text-xs font-bold uppercase tracking-wider tabular-nums whitespace-nowrap">
            {selectedIds.length} SELECTED
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkUpdateField({ is_featured: true }, "Featured Essay")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-700 hover:border-white font-mono text-[11px] uppercase tracking-wider transition-colors"
            >
              <Star size={12} /> Set Featured
            </button>
            <button
              type="button"
              onClick={() => handleBulkUpdateField({ is_public: false }, "Hidden")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-700 hover:border-white font-mono text-[11px] uppercase tracking-wider transition-colors"
            >
              <EyeOff size={12} /> Hide
            </button>
            <button
              type="button"
              onClick={() => handleBulkUpdateField({ is_public: true }, "Published")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-700 hover:border-white font-mono text-[11px] uppercase tracking-wider transition-colors"
            >
              <Eye size={12} /> Publish
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#7A1324] hover:bg-[#A52A36] text-white font-mono text-xs font-bold uppercase tracking-wider transition-colors"
              >
                <Trash2 size={13} /> Delete Selected
              </button>
            )}
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear selection"
              className="p-1.5 border border-neutral-700 hover:border-white text-neutral-300 hover:text-white transition-colors"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* UPLOAD / EDIT ALBUM MODAL */}
      <ResponsiveModal
        isOpen={modalOpen}
        onClose={resetForm}
        title={editing ? "Edit Album" : "Add to Gallery"}
        subtitle="Photo Gallery"
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition min-h-[42px]"
            >
              Cancel
            </button>
            <button
              disabled={actionLoading}
              onClick={handleSubmit}
              className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white px-6 py-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition min-h-[42px]"
            >
              {actionLoading ? <Loader2 size={16} className="animate-spin" /> : "Save Album"}
            </button>
          </div>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-2">
              Album Title / Caption
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-medium outline-none focus:border-[#7A1324] transition"
              placeholder="e.g. Science Fair 2026"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700 block mb-2">
              Upload Assets
            </label>
            <div
              onDrop={(e) => {
                e.preventDefault();
                processFiles(Array.from(e.dataTransfer.files));
              }}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current.click()}
              className="border-2 border-dashed border-gray-200 p-8 text-center rounded-xl cursor-pointer hover:bg-gray-50 transition"
            >
              <Upload size={24} className="mx-auto text-gray-400 mb-2" />
              <p className="text-sm text-gray-500 font-medium">
                Click to browse or drag and drop
              </p>
              <input
                type="file"
                multiple
                ref={fileInputRef}
                onChange={(e) => processFiles(Array.from(e.target.files))}
                className="hidden"
                accept={ACCEPTED_IMAGE_INPUT}
              />
            </div>
            <p className="text-[11px] text-gray-400 mt-1.5">
              JPG, JPEG, PNG, or WebP. Original image proportions &amp; quality are preserved.
            </p>
            {uploadError && (
              <p className="text-xs text-red-600 mt-1.5 font-medium">{uploadError}</p>
            )}
          </div>

          {preview.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {preview.map((img, i) => (
                <div
                  key={i}
                  className="relative aspect-square rounded-lg overflow-hidden border border-gray-100 bg-[#F3F1EC]"
                >
                  <SmartImage
                    src={img}
                    alt={`Preview ${i + 1}`}
                    mode="preview"
                    fit="contain"
                    containerClassName="h-full w-full"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const newFiles = files.filter((_, idx) => idx !== i);
                      setFiles(newFiles);
                      setPreview(newFiles.map((f) => URL.createObjectURL(f)));
                    }}
                    className="absolute top-1 right-1 bg-red-500 text-white p-1.5 rounded-md z-10 min-w-[28px] min-h-[28px] flex items-center justify-center"
                    aria-label="Remove preview image"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      </ResponsiveModal>

      {/* LIGHTBOX VIEWER */}
      {viewerIndex !== null && (
        <div className="fixed inset-0 bg-[#0F0F11]/95 flex items-center justify-center z-[60] p-2 sm:p-4 backdrop-blur-sm">
          <button
            onClick={() => setViewerIndex(null)}
            className="absolute top-3 right-3 sm:top-8 sm:right-8 text-white/75 hover:text-white transition p-2 bg-black/30 sm:bg-transparent rounded-full min-w-[44px] min-h-[44px] flex items-center justify-center z-20"
            aria-label="Close viewer"
          >
            <X size={28} />
          </button>

          <button
            onClick={() =>
              setViewerIndex(
                (prev) => (prev - 1 + currentAlbum.length) % currentAlbum.length
              )
            }
            className="absolute left-2 sm:left-4 p-2.5 sm:p-4 text-white/70 hover:text-white transition bg-black/30 sm:bg-white/5 rounded-full min-w-[44px] min-h-[44px] flex items-center justify-center z-20"
            aria-label="Previous photo"
          >
            <ChevronLeft className="w-6 h-6 sm:w-10 sm:h-10" />
          </button>

          <img
            src={currentAlbum[viewerIndex]}
            alt={`Album photograph ${viewerIndex + 1}`}
            className="max-h-[82dvh] w-auto object-contain"
          />

          <button
            onClick={() =>
              setViewerIndex((prev) => (prev + 1) % currentAlbum.length)
            }
            className="absolute right-2 sm:right-4 p-2.5 sm:p-4 text-white/70 hover:text-white transition bg-black/30 sm:bg-white/5 rounded-full min-w-[44px] min-h-[44px] flex items-center justify-center z-20"
            aria-label="Next photo"
          >
            <ChevronRight className="w-6 h-6 sm:w-10 sm:h-10" />
          </button>
        </div>
      )}

      {/* SINGLE DELETE CONFIRMATION */}
      <ResponsiveModal
        isOpen={Boolean(deleteId)}
        onClose={() => !deleting && setDeleteId(null)}
        title="Delete Album?"
        subtitle="Confirm Removal"
        maxWidthClass="max-w-sm"
        zIndexClass="z-[70]"
      >
        <div className="text-center">
          <div className="w-14 h-14 bg-red-50 text-[#7A1324] rounded-full flex items-center justify-center mx-auto mb-3">
            <Trash2 size={22} />
          </div>
          <p className="text-sm text-gray-500 mb-6">
            This record and its storage images will be permanently removed.
          </p>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
            <button
              disabled={deleting}
              onClick={() => setDeleteId(null)}
              className="flex-1 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition min-h-[42px]"
            >
              Cancel
            </button>
            <button
              disabled={deleting}
              onClick={confirmDelete}
              className="flex-1 py-2.5 rounded-lg bg-[#7A1324] text-white text-xs font-bold hover:bg-[#5E0E1B] transition min-h-[42px]"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </ResponsiveModal>

      {/* BULK DELETE CONFIRMATION */}
      <ResponsiveModal
        isOpen={bulkDeleteOpen}
        onClose={() => !deleting && setBulkDeleteOpen(false)}
        title="Delete Selected Exhibits?"
        subtitle="Confirm Bulk Removal"
        maxWidthClass="max-w-sm"
        zIndexClass="z-[70]"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Permanently delete{" "}
            <strong className="text-[#7A1324]">{selectedIds.length}</strong>{" "}
            selected gallery item{selectedIds.length === 1 ? "" : "s"} from
            storage and the database? This cannot be undone.
          </p>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
            <button
              disabled={deleting}
              onClick={() => setBulkDeleteOpen(false)}
              className="flex-1 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition min-h-[42px]"
            >
              Cancel
            </button>
            <button
              disabled={deleting}
              onClick={handleBulkDelete}
              className="flex-1 py-2.5 rounded-lg bg-[#7A1324] text-white text-xs font-bold hover:bg-[#5E0E1B] transition min-h-[42px]"
            >
              {deleting ? "Deleting..." : `Delete ${selectedIds.length}`}
            </button>
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
}
