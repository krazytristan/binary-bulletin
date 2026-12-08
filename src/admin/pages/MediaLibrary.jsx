import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import {
  ACCEPTED_IMAGE_INPUT,
  validateImageFile,
  createThumbnailFile,
  formatFileSize,
} from "../../utils/imageUtils";
import {
  AdminPageHeader,
  AdminKpiCard,
  AdminKpiGrid,
  AdminPagination,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import {
  Upload,
  Search,
  Trash2,
  Copy,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Check,
  X,
  Globe,
  Lock,
  Loader2,
  Image as ImageIcon,
  Star,
  LayoutGrid,
  List,
  CheckSquare,
  Square,
  Sparkles,
  CloudUpload,
} from "lucide-react";

const BUCKETS = ["articles", "events", "pubmats", "avatars"];

const ALBUM_FILTERS = [
  { id: "ALL", label: "ALL ASSETS" },
  { id: "CAMPUS LIFE", label: "CAMPUS LIFE" },
  { id: "EVENTS", label: "EVENTS" },
  { id: "SPORTS", label: "SPORTS" },
  { id: "PORTRAITS", label: "PORTRAITS" },
  { id: "FEATURES", label: "FEATURES" },
  { id: "GRAPHICS", label: "GRAPHICS" },
];

const CATEGORY_OPTIONS = [
  "Campus Life",
  "Events",
  "Sports",
  "Portraits",
  "Features",
  "Graphics",
];

function extractStorageLocation(item) {
  if (!item) return { bucket: null, path: null };
  const rawUrl = item.file_url || item.url || "";
  const match = rawUrl.match(
    /\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/
  );
  if (match) {
    const bucket = decodeURIComponent(match[1]);
    let path = decodeURIComponent(match[2]);
    if (path.startsWith(`${bucket}/`)) {
      path = path.slice(bucket.length + 1);
    }
    return { bucket, path };
  }
  const bucket = item.bucket || item.folder || "articles";
  let path =
    item.file_path ||
    item.path ||
    item.storage_path ||
    item.file_name ||
    item.name ||
    "";
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep raw path if not URI-encoded
  }
  if (path.startsWith(`${bucket}/`)) {
    path = path.slice(bucket.length + 1);
  }
  return { bucket, path: path || null };
}

export default function MediaLibrary() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageMedia");
  const canDelete = hasPermission(role, "deleteMedia");

  const fileInputRef = useRef(null);

  const [mediaRecords, setMediaRecords] = useState([]);
  const [bucketFiles, setBucketFiles] = useState([]);
  const [usageMap, setUsageMap] = useState({});
  const [loading, setLoading] = useState(true);

  // Upload dropzone state
  const [dropzoneOpen, setDropzoneOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [uploadBucket, setUploadBucket] = useState("articles");

  // Filters, view mode & pagination
  const [kpiFilter, setKpiFilter] = useState("ALL"); // ALL | PUBLIC | FEATURED | INTERNAL
  const [albumFilter, setAlbumFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("grid"); // grid | list
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Selection, inspector drawer & modals
  const [selectedIds, setSelectedIds] = useState([]);
  const [lastSelectedId, setLastSelectedId] = useState(null);
  const [inspectorItem, setInspectorItem] = useState(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const [medRes, artRes, annRes, evRes, galRes] = await Promise.all([
        supabase
          .from("media")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("articles").select("id, title, image_url, content"),
        supabase.from("announcements").select("id, title, image_url"),
        supabase.from("events").select("id, title, image_url"),
        supabase.from("gallery").select("id, title, images"),
      ]);

      const dbMedia = medRes.data || [];
      setMediaRecords(dbMedia);

      // Build reference index by URL
      const refs = {};
      const addRef = (url, label) => {
        if (!url) return;
        if (!refs[url]) refs[url] = [];
        refs[url].push(label);
      };
      (artRes.data || []).forEach((a) => {
        addRef(a.image_url, `Article: ${a.title}`);
      });
      (annRes.data || []).forEach((a) =>
        addRef(a.image_url, `Announcement: ${a.title}`)
      );
      (evRes.data || []).forEach((e) => addRef(e.image_url, `Event: ${e.title}`));
      (galRes.data || []).forEach((g) => {
        (g.images || []).forEach((imgUrl) =>
          addRef(imgUrl, `Gallery: ${g.title}`)
        );
      });
      setUsageMap(refs);

      // Scan storage buckets so legacy uploaded assets also show up
      const discovered = [];
      for (const bucket of BUCKETS) {
        const { data: list } = await supabase.storage
          .from(bucket)
          .list("", { limit: 100 });
        if (list) {
          list.forEach((f) => {
            if (!f.name || f.id === null) return;
            const {
              data: { publicUrl },
            } = supabase.storage.from(bucket).getPublicUrl(f.name);
            discovered.push({
              id: `storage-${bucket}-${f.name}`,
              isStorageOnly: true,
              bucket,
              storage_path: f.name,
              file_name: f.name,
              file_url: publicUrl,
              folder: bucket,
              is_public: false,
              is_featured: false,
              created_at: f.created_at,
            });
          });
        }
      }
      setBucketFiles(discovered);
    } catch (err) {
      console.error("Media load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  // Merge DB media records + undiscovered bucket items
  const combinedItems = useMemo(() => {
    const dbUrls = new Set(mediaRecords.map((m) => m.file_url));
    return [
      ...mediaRecords.map((m) => ({
        ...m,
        folder: m.folder || "articles",
        album_name: m.album_name || "",
      })),
      ...bucketFiles.filter((bf) => !dbUrls.has(bf.file_url)),
    ];
  }, [mediaRecords, bucketFiles]);

  // KPI metrics
  const kpiStats = useMemo(() => {
    const total = combinedItems.length;
    const publicCount = combinedItems.filter(
      (it) => !it.isStorageOnly && it.is_public !== false
    ).length;
    const featuredCount = combinedItems.filter((it) =>
      Boolean(it.is_featured)
    ).length;
    const internalCount = combinedItems.filter(
      (it) =>
        it.isStorageOnly ||
        it.is_public === false ||
        (usageMap[it.file_url]?.length || 0) === 0
    ).length;
    return { total, publicCount, featuredCount, internalCount };
  }, [combinedItems, usageMap]);

  // Filtered items
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedItems.filter((item) => {
      if (kpiFilter === "PUBLIC" && (item.isStorageOnly || item.is_public === false)) {
        return false;
      }
      if (kpiFilter === "FEATURED" && !item.is_featured) {
        return false;
      }
      if (
        kpiFilter === "INTERNAL" &&
        !item.isStorageOnly &&
        item.is_public !== false &&
        (usageMap[item.file_url]?.length || 0) > 0
      ) {
        return false;
      }

      if (albumFilter !== "ALL") {
        const albumMatch =
          (item.album_name || "").toUpperCase() === albumFilter ||
          (item.folder || "").toUpperCase() === albumFilter ||
          (Array.isArray(item.tags) &&
            item.tags.some((t) => String(t).toUpperCase() === albumFilter));
        if (!albumMatch) return false;
      }

      if (q) {
        const hay = `${item.title || ""} ${item.file_name || ""} ${
          item.alt_text || ""
        } ${item.caption || ""} ${item.credit || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedItems, kpiFilter, albumFilter, searchQuery, usageMap]);

  // Reset pagination and selection when filters change
  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
    setLastSelectedId(null);
  }, [kpiFilter, albumFilter, searchQuery, pageSize]);

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, currentPage, pageSize]);

  const computeFileHash = async (file) => {
    try {
      if (!window.crypto?.subtle) return null;
      const buf = await file.arrayBuffer();
      const digest = await window.crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return null;
    }
  };

  const processUploadFiles = async (files) => {
    if (!files || files.length === 0 || !canManage) return;

    setUploading(true);
    setUploadProgress({ current: 0, total: files.length });
    let successCount = 0;
    const rejectedMessages = [];

    try {
      for (let idx = 0; idx < files.length; idx += 1) {
        const file = files[idx];
        setUploadProgress({ current: idx + 1, total: files.length });

        const validation = await validateImageFile(file);
        if (!validation.valid) {
          rejectedMessages.push(`${file.name}: ${validation.error}`);
          continue;
        }

        const contentHash = await computeFileHash(file);
        const duplicate = mediaRecords.find(
          (m) =>
            (contentHash && m.content_hash === contentHash) ||
            (m.file_name === file.name &&
              Number(m.file_size) === Number(file.size))
        );
        if (duplicate) {
          rejectedMessages.push(
            `${file.name}: Duplicate image already exists in Media Library.`
          );
          continue;
        }

        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const baseId = `${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 7)}`;
        const cleanName = `${baseId}.${ext}`;

        const { error: upErr } = await supabase.storage
          .from(uploadBucket)
          .upload(cleanName, file);
        if (upErr) throw upErr;

        const {
          data: { publicUrl },
        } = supabase.storage.from(uploadBucket).getPublicUrl(cleanName);

        let thumbnailUrl = null;
        const thumbFile = await createThumbnailFile(file, 480, 0.82);
        if (thumbFile) {
          const thumbExt = thumbFile.name.split(".").pop() || "webp";
          const thumbPath = `thumbs/${baseId}_thumb.${thumbExt}`;
          const { error: thumbErr } = await supabase.storage
            .from(uploadBucket)
            .upload(thumbPath, thumbFile);
          if (!thumbErr) {
            thumbnailUrl = supabase.storage
              .from(uploadBucket)
              .getPublicUrl(thumbPath).data.publicUrl;
          }
        }

        const basePayload = {
          file_name: file.name,
          file_url: publicUrl,
          uploaded_by: user?.id || null,
        };
        const extPayload = {
          ...basePayload,
          title: file.name.replace(/\.[^/.]+$/, ""),
          folder: uploadBucket,
          storage_path: cleanName,
          file_size: file.size,
          mime_type: file.type,
        };
        const richPayload = {
          ...extPayload,
          thumbnail_url: thumbnailUrl,
          width: validation.width,
          height: validation.height,
          orientation: validation.orientation,
          content_hash: contentHash || null,
          album_name: albumFilter !== "ALL" ? albumFilter : null,
        };

        let { error: dbErr } = await supabase.from("media").insert(richPayload);
        if (dbErr && /column .* does not exist/i.test(dbErr.message || "")) {
          const extRetry = await supabase.from("media").insert(extPayload);
          dbErr = extRetry.error;
          if (dbErr && /column .* does not exist/i.test(dbErr.message || "")) {
            const retry = await supabase.from("media").insert(basePayload);
            dbErr = retry.error;
          }
        }
        if (dbErr) throw dbErr;
        successCount += 1;
      }

      if (successCount > 0) {
        await logActivity({
          action: `Uploaded ${successCount} image(s) to "${uploadBucket}"`,
          userId: user?.id,
          userName: profile?.full_name,
          userRole: role,
          entityType: "media",
        });
      }

      if (rejectedMessages.length > 0 && successCount === 0) {
        showToast("error", rejectedMessages[0]);
      } else if (rejectedMessages.length > 0) {
        showToast(
          "error",
          `Uploaded ${successCount}; skipped ${rejectedMessages.length} file(s).`
        );
      } else if (successCount > 0) {
        showToast(
          "success",
          `Uploaded ${successCount} asset(s) to ${uploadBucket}.`
        );
      }
      loadMedia();
    } catch (err) {
      showToast("error", err.message || "Media upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress({ current: 0, total: 0 });
    }
  };

  const handleMultiUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    await processUploadFiles(files);
    e.target.value = "";
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (!canManage) return;
    const files = Array.from(e.dataTransfer.files || []);
    await processUploadFiles(files);
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!inspectorItem || !canManage) return;
    setSavingMeta(true);

    try {
      if (inspectorItem.isStorageOnly) {
        const { error } = await supabase.from("media").insert({
          file_name: inspectorItem.file_name,
          file_url: inspectorItem.file_url,
          uploaded_by: user?.id || null,
          title: inspectorItem.title || inspectorItem.file_name,
          caption: inspectorItem.caption || null,
          credit: inspectorItem.credit || null,
          alt_text: inspectorItem.alt_text || null,
          folder: inspectorItem.folder || "articles",
          album_name: inspectorItem.album_name || null,
          is_public: inspectorItem.is_public !== false,
        });
        if (error) throw error;
      } else {
        const updatePayload = {
          title: inspectorItem.title || null,
          caption: inspectorItem.caption || null,
          credit: inspectorItem.credit || null,
          alt_text: inspectorItem.alt_text || null,
          folder: inspectorItem.folder || "articles",
          album_name: inspectorItem.album_name || null,
          is_public: inspectorItem.is_public !== false,
          is_featured: Boolean(inspectorItem.is_featured),
        };

        let { error } = await supabase
          .from("media")
          .update(updatePayload)
          .eq("id", inspectorItem.id);

        if (error && /column .* does not exist/i.test(error.message || "")) {
          const {
            is_public: _pub,
            is_featured: _feat,
            album_name: _alb,
            ...fallbackPayload
          } = updatePayload;
          const retry = await supabase
            .from("media")
            .update(fallbackPayload)
            .eq("id", inspectorItem.id);
          error = retry.error;
        }
        if (error) throw error;
      }

      showToast("success", "Media metadata & visibility saved.");
      setInspectorItem(null);
      loadMedia();
    } catch (err) {
      showToast("error", err.message || "Failed to save metadata.");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete || deleting) return;
    setDeleting(true);
    const target = deleteTarget;

    try {
      // 1. Delete physical file from Supabase Storage first
      const { bucket, path } = extractStorageLocation(target);
      if (bucket && path) {
        const { data: storageData, error: storageErr } = await supabase.storage
          .from(bucket)
          .remove([path]);
        if (storageErr) {
          throw new Error(
            `Storage delete failed (${bucket}/${path}): ${storageErr.message}`
          );
        }
        if (target.isStorageOnly && (!storageData || storageData.length === 0)) {
          throw new Error(
            `Storage delete blocked by Supabase Storage RLS policy (0 objects removed for ${bucket}/${path}).`
          );
        }
      }

      // Remove generated thumbnail if stored
      if (target.thumbnail_url && target.thumbnail_url !== target.file_url) {
        const thumbLoc = extractStorageLocation({
          file_url: target.thumbnail_url,
        });
        if (thumbLoc.bucket && thumbLoc.path) {
          await supabase.storage.from(thumbLoc.bucket).remove([thumbLoc.path]);
        }
      }

      // 2. Delete metadata record from the media table with .select() verification
      if (!target.isStorageOnly && target.id) {
        const { data: deletedRows, error: dbErr } = await supabase
          .from("media")
          .delete()
          .eq("id", target.id)
          .select();
        if (dbErr) {
          if (dbErr.code === "23503") {
            throw new Error(
              "Cannot delete: this image is still referenced as an article cover image."
            );
          }
          throw dbErr;
        }
        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            "Delete blocked by Supabase RLS policy (0 rows affected)"
          );
        }
      }

      await logActivity({
        action: `Deleted media asset "${target.title || target.file_name}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "media",
        entityId: target.id ? String(target.id) : null,
      });

      // Update local state immediately (filter both mediaRecords and bucketFiles by id & file_url)
      setMediaRecords((prev) =>
        prev.filter((m) => m.id !== target.id && m.file_url !== target.file_url)
      );
      setBucketFiles((prev) =>
        prev.filter((b) => b.id !== target.id && b.file_url !== target.file_url)
      );
      setSelectedIds((prev) => prev.filter((sid) => sid !== String(target.id)));
      if (inspectorItem?.id === target.id) setInspectorItem(null);

      setDeleteTarget(null);
      showToast("success", "Media asset permanently deleted from storage and database.");
    } catch (err) {
      showToast("error", err.message || "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  // Selection helpers
  const toggleItemSelection = (id, shiftKey = false) => {
    const idStr = String(id);
    if (shiftKey && lastSelectedId) {
      const visibleIds = paginatedItems.map((it) => String(it.id));
      const a = visibleIds.indexOf(String(lastSelectedId));
      const b = visibleIds.indexOf(idStr);
      if (a !== -1 && b !== -1) {
        const [start, end] = a < b ? [a, b] : [b, a];
        const rangeIds = visibleIds.slice(start, end + 1);
        setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
        setLastSelectedId(idStr);
        return;
      }
    }
    setSelectedIds((prev) =>
      prev.includes(idStr)
        ? prev.filter((item) => item !== idStr)
        : [...prev, idStr]
    );
    setLastSelectedId(idStr);
  };

  const allVisibleSelected =
    paginatedItems.length > 0 &&
    paginatedItems.every((it) => selectedIds.includes(String(it.id)));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedItems.map((it) => String(it.id)));
    }
    setLastSelectedId(null);
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setLastSelectedId(null);
  };

  const handleBulkTogglePublic = async (makePublic) => {
    if (selectedIds.length === 0 || bulkUpdating) return;
    const selectedItems = combinedItems.filter((it) =>
      selectedIds.includes(String(it.id))
    );
    const dbIds = selectedItems
      .filter((it) => !it.isStorageOnly && it.id)
      .map((it) => it.id);
    if (dbIds.length === 0) {
      showToast(
        "error",
        "Selected items are storage-only and have no database metadata record."
      );
      return;
    }

    setBulkUpdating(true);
    try {
      const { error } = await supabase
        .from("media")
        .update({ is_public: makePublic })
        .in("id", dbIds);
      if (error) throw error;

      setMediaRecords((prev) =>
        prev.map((m) =>
          dbIds.includes(m.id) ? { ...m, is_public: makePublic } : m
        )
      );
      showToast(
        "success",
        `Updated ${dbIds.length} item(s) to ${
          makePublic ? "Public Gallery" : "Private"
        }.`
      );
      clearSelection();
    } catch (err) {
      showToast("error", err.message || "Could not update gallery visibility.");
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || !canDelete || deleting) return;
    setDeleting(true);
    const selectedItems = combinedItems.filter((it) =>
      selectedIds.includes(String(it.id))
    );

    try {
      const pathsByBucket = {};
      selectedItems.forEach((item) => {
        const loc = extractStorageLocation(item);
        if (loc.bucket && loc.path) {
          if (!pathsByBucket[loc.bucket]) pathsByBucket[loc.bucket] = new Set();
          pathsByBucket[loc.bucket].add(loc.path);
        }
        if (item.thumbnail_url && item.thumbnail_url !== item.file_url) {
          const tLoc = extractStorageLocation({ file_url: item.thumbnail_url });
          if (tLoc.bucket && tLoc.path) {
            if (!pathsByBucket[tLoc.bucket])
              pathsByBucket[tLoc.bucket] = new Set();
            pathsByBucket[tLoc.bucket].add(tLoc.path);
          }
        }
      });

      for (const [bucket, pathSet] of Object.entries(pathsByBucket)) {
        const paths = Array.from(pathSet);
        if (paths.length > 0) {
          const { data: storageData, error: storageErr } = await supabase.storage
            .from(bucket)
            .remove(paths);
          if (storageErr) {
            throw new Error(
              `Storage bulk delete failed (${bucket}): ${storageErr.message}`
            );
          }
          if (!storageData || storageData.length === 0) {
            throw new Error(
              `Storage bulk delete blocked by RLS for bucket "${bucket}".`
            );
          }
        }
      }

      const dbIds = selectedItems
        .filter((it) => !it.isStorageOnly && it.id)
        .map((it) => it.id);
      if (dbIds.length > 0) {
        const { data: deletedRows, error: dbErr } = await supabase
          .from("media")
          .delete()
          .in("id", dbIds)
          .select("id");
        if (dbErr) {
          if (dbErr.code === "23503") {
            throw new Error(
              "Some selected images are still referenced by another record."
            );
          }
          throw dbErr;
        }
        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            "Database bulk delete returned 0 rows. Ensure the media DELETE RLS policy is enabled."
          );
        }
      }

      await logActivity({
        action: `Bulk deleted ${selectedItems.length} media asset(s)`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "media",
      });

      const idSet = new Set(selectedIds);
      const urlSet = new Set(selectedItems.map((it) => it.file_url).filter(Boolean));
      setMediaRecords((prev) =>
        prev.filter((m) => !idSet.has(String(m.id)) && !urlSet.has(m.file_url))
      );
      setBucketFiles((prev) =>
        prev.filter((b) => !idSet.has(String(b.id)) && !urlSet.has(b.file_url))
      );
      if (inspectorItem && idSet.has(String(inspectorItem.id))) {
        setInspectorItem(null);
      }

      clearSelection();
      setBulkDeleteOpen(false);
      showToast("success", `Deleted ${selectedItems.length} asset(s).`);
    } catch (err) {
      showToast("error", err.message || "Bulk delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  const copyUrl = (id, url) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    showToast("success", "Public asset URL copied to clipboard.");
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-24">
      {/* Toast Notification */}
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

      {/* Standardized Top Page Header */}
      <AdminPageHeader
        section="MEDIA & ISSUES • DIGITAL ASSET VAULT"
        title="MEDIA LIBRARY"
        subtitle="Upload, organize, tag, and manage publication images, graphics, and visual assets across articles and the public Gallery."
        actions={
          <>
            <button
              type="button"
              onClick={loadMedia}
              disabled={loading}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              SYNC BUCKET
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => setDropzoneOpen((v) => !v)}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                <Upload size={14} />
                UPLOAD MEDIA
              </button>
            )}
          </>
        }
      />

      {/* 4-Card Glassmorphic KPI Strip */}
      <AdminKpiGrid columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          index={0}
          label="TOTAL ASSETS"
          value={kpiStats.total}
          sub="All vault & bucket files"
          icon={ImageIcon}
          active={kpiFilter === "ALL"}
          onClick={() => setKpiFilter("ALL")}
        />
        <AdminKpiCard
          index={1}
          label="PUBLIC GALLERY"
          value={kpiStats.publicCount}
          sub="Synced to public Gallery"
          icon={Globe}
          active={kpiFilter === "PUBLIC"}
          onClick={() => setKpiFilter("PUBLIC")}
        />
        <AdminKpiCard
          index={2}
          label="FEATURED SPOTLIGHT"
          value={kpiStats.featuredCount}
          sub="Highlighted visual picks"
          icon={Star}
          active={kpiFilter === "FEATURED"}
          onClick={() => setKpiFilter("FEATURED")}
        />
        <AdminKpiCard
          index={3}
          label="INTERNAL / UNASSIGNED"
          value={kpiStats.internalCount}
          sub="Private or unlinked assets"
          icon={Lock}
          active={kpiFilter === "INTERNAL"}
          onClick={() => setKpiFilter("INTERNAL")}
        />
      </AdminKpiGrid>

      {/* Collapsible / Inline Drag-and-Drop Upload Dropzone */}
      {canManage && (dropzoneOpen || uploading) && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
            isDragging
              ? "border-[#7A1324] bg-[#7A1324]/5 dark:bg-[#7A1324]/15"
              : "border-[#CBD5E1] dark:border-neutral-700 hover:border-[#7A1324] bg-white/60 dark:bg-[#18181B]/60"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_IMAGE_INPUT}
            multiple
            onChange={handleMultiUpload}
            className="hidden"
          />

          <div className="max-w-lg mx-auto space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#7A1324]/10 text-[#7A1324] dark:text-rose-400 flex items-center justify-center">
              {uploading ? (
                <Loader2 size={22} className="animate-spin" />
              ) : (
                <CloudUpload size={22} />
              )}
            </div>

            <div>
              <p className="font-serif font-bold text-base text-neutral-900 dark:text-white">
                {uploading
                  ? `Uploading ${uploadProgress.current} of ${uploadProgress.total} asset(s)...`
                  : "Drag & drop newsroom photos or graphics here"}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Preserves original resolution and generates proportional WebP thumbnails automatically.
              </p>
            </div>

            {uploading && uploadProgress.total > 0 && (
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-neutral-800 overflow-hidden">
                <div
                  className="h-full bg-[#7A1324] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (uploadProgress.current / uploadProgress.total) * 100
                    )}%`,
                  }}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <div className="inline-flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  TARGET BUCKET:
                </span>
                <select
                  value={uploadBucket}
                  onChange={(e) => setUploadBucket(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-[11px] font-bold uppercase text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
                >
                  {BUCKETS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                <Upload size={13} />
                BROWSE FILES
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Frosted Filter & Selection Toolbar */}
      <div className="backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
        {/* Category / Album Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {ALBUM_FILTERS.map((pill) => {
            const active = albumFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setAlbumFilter(pill.id)}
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

        {/* Search + Select All + View Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, alt text, credit..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1324]"
            />
          </div>

          <button
            type="button"
            onClick={toggleSelectAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 transition-colors"
          >
            {allVisibleSelected ? (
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
              onClick={() => setViewMode("list")}
              title="Compact List View"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === "list"
                  ? "bg-[#7A1324] text-white"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Media Vault Grid / List */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#7A1324]" />
          <span className="font-mono text-[11px] uppercase tracking-widest text-neutral-400">
            Scanning media vault &amp; storage buckets...
          </span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-14 text-center space-y-2">
          <ImageIcon className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700" />
          <p className="font-serif text-lg font-bold text-neutral-800 dark:text-neutral-200">
            No media assets match your filter
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Upload a new asset or reset the active KPI / album filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {paginatedItems.map((item) => {
                const isSelected = selectedIds.includes(String(item.id));
                const isFeatured = Boolean(item.is_featured);
                const isPublic = !item.isStorageOnly && item.is_public !== false;

                return (
                  <div
                    key={item.id}
                    onClick={() => setInspectorItem({ ...item })}
                    className={`group bg-white dark:bg-[#18181B] border rounded-xl overflow-hidden transition-all duration-200 cursor-pointer flex flex-col ${
                      isSelected
                        ? "ring-2 ring-[#7A1324] border-[#7A1324]"
                        : "border-[#E2E8F0] dark:border-neutral-800 hover:border-[#7A1324]/50"
                    }`}
                  >
                    {/* Fixed aspect-[4/3] matte container */}
                    <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800 overflow-hidden relative">
                      <img
                        src={item.thumbnail_url || item.file_url}
                        alt={item.alt_text || item.title || item.file_name}
                        loading="lazy"
                        className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
                      />

                      {isSelected && (
                        <div className="absolute inset-0 bg-[#7A1324]/10 pointer-events-none" />
                      )}

                      {/* Top-left multi-select checkbox */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleItemSelection(item.id, e.shiftKey);
                        }}
                        aria-label="Select asset"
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

                      {/* Top-right Space Mono visibility badge */}
                      <div className="absolute top-2.5 right-2.5 z-10">
                        {isFeatured ? (
                          <span className="px-2 py-0.5 rounded bg-[#7A1324] text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                            FEATURED
                          </span>
                        ) : isPublic ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                            PUBLIC GALLERY
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-700/90 text-white font-mono text-[9px] font-bold uppercase tracking-wider shadow-sm">
                            PRIVATE
                          </span>
                        )}
                      </div>

                      {/* Quick hover COPY URL + DELETE icons */}
                      <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyUrl(item.id, item.file_url);
                          }}
                          title="Copy Public URL"
                          className="p-1.5 rounded-lg bg-white/95 dark:bg-[#18181B]/95 border border-[#E2E8F0] dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:text-[#7A1324] shadow-sm"
                        >
                          {copiedId === item.id ? (
                            <Check size={13} className="text-emerald-600" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(item);
                            }}
                            title="Delete Asset"
                            className="p-1.5 rounded-lg bg-white/95 dark:bg-[#18181B]/95 border border-[#E2E8F0] dark:border-neutral-700 text-red-600 hover:bg-red-50 shadow-sm"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Fixed-Height Footer */}
                    <div className="p-3.5 space-y-1.5">
                      <p className="font-medium text-sm text-neutral-900 dark:text-white truncate">
                        {item.title || item.file_name || "Untitled Asset"}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                        <span className="truncate">
                          {item.credit || "Staff Photo"} •{" "}
                          {item.created_at
                            ? new Date(item.created_at).toLocaleDateString()
                            : "—"}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 text-[9px] font-bold uppercase shrink-0">
                          {item.album_name || item.folder || "articles"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Compact List View */
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl divide-y divide-[#E2E8F0] dark:divide-neutral-800 overflow-hidden">
              {paginatedItems.map((item) => {
                const isSelected = selectedIds.includes(String(item.id));
                const isPublic = !item.isStorageOnly && item.is_public !== false;
                return (
                  <div
                    key={item.id}
                    onClick={() => setInspectorItem({ ...item })}
                    className={`p-3 flex items-center gap-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-neutral-800/40 ${
                      isSelected ? "bg-[#7A1324]/5 dark:bg-[#7A1324]/15" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleItemSelection(item.id, e.shiftKey);
                      }}
                      className="text-neutral-400 hover:text-[#7A1324] shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare size={16} className="text-[#7A1324]" />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>
                    <div className="w-14 h-11 rounded-lg bg-[#F3F1EC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 overflow-hidden shrink-0">
                      <img
                        src={item.thumbnail_url || item.file_url}
                        alt={item.title || item.file_name}
                        className="w-full h-full object-contain p-1"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-neutral-900 dark:text-white truncate">
                        {item.title || item.file_name}
                      </p>
                      <p className="font-mono text-[10px] text-neutral-500 truncate">
                        {item.credit || "Staff Photo"} •{" "}
                        {item.album_name || item.folder || "articles"}
                        {item.file_size
                          ? ` • ${formatFileSize(item.file_size)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold uppercase shrink-0 ${
                        item.is_featured
                          ? "bg-[#7A1324] text-white"
                          : isPublic
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
                      }`}
                    >
                      {item.is_featured
                        ? "FEATURED"
                        : isPublic
                          ? "PUBLIC"
                          : "PRIVATE"}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyUrl(item.id, item.file_url);
                      }}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-[#7A1324]"
                      title="Copy URL"
                    >
                      <Copy size={14} />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(item);
                        }}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Reusable Pagination Bar */}
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden">
            <AdminPagination
              currentPage={currentPage}
              totalItems={filteredItems.length}
              pageSize={pageSize}
              pageSizeOptions={[12, 24, 48]}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="ASSETS"
              className="border-t-0"
            />
          </div>
        </div>
      )}

      {/* Floating Dark Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-3 rounded-2xl bg-[#18181B]/95 text-white border border-white/15 shadow-2xl backdrop-blur-md flex flex-wrap items-center gap-2.5 animate-in fade-in slide-in-from-bottom-4">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider px-2 text-rose-300">
            {selectedIds.length} ITEMS SELECTED
          </span>
          <div className="h-4 w-px bg-white/15" />
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleBulkTogglePublic(true)}
            className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white transition-colors disabled:opacity-50"
          >
            SET PUBLIC
          </button>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleBulkTogglePublic(false)}
            className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 transition-colors disabled:opacity-50"
          >
            SET PRIVATE
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(true)}
              className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              DELETE SELECTED
            </button>
          )}
          <button
            type="button"
            onClick={clearSelection}
            className="px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase text-neutral-400 hover:text-white"
          >
            CLEAR
          </button>
        </div>
      )}

      {/* Centered Asset Inspector Modal */}
      {inspectorItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
          onClick={() => setInspectorItem(null)}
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
                  DIGITAL ASSET INSPECTOR
                </p>
                <h2 className="font-serif text-xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-0.5 truncate max-w-[380px]">
                  {inspectorItem.title || inspectorItem.file_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectorItem(null)}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveMetadata}
              className="flex-1 overflow-y-auto p-6 space-y-5"
            >
              {/* Large object-contain preview */}
              <div className="aspect-[4/3] w-full rounded-xl bg-[#F3F1EC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 overflow-hidden relative">
                <img
                  src={inspectorItem.file_url}
                  alt={inspectorItem.alt_text || inspectorItem.title}
                  className="w-full h-full object-contain p-3"
                />
              </div>

              {/* Technical specs + Copy URL */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800">
                <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 space-x-2">
                  <span>
                    {inspectorItem.width && inspectorItem.height
                      ? `${inspectorItem.width}×${inspectorItem.height}px`
                      : "Original"}
                  </span>
                  {inspectorItem.file_size && (
                    <span>• {formatFileSize(inspectorItem.file_size)}</span>
                  )}
                  <span>• {inspectorItem.folder || "articles"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyUrl(inspectorItem.id, inspectorItem.file_url)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase bg-white dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]"
                  >
                    <Copy size={11} />
                    COPY URL
                  </button>
                  <a
                    href={inspectorItem.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-700 text-neutral-500 hover:text-[#7A1324]"
                    title="Open original"
                  >
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                  ASSET TITLE
                </label>
                <input
                  type="text"
                  value={inspectorItem.title || ""}
                  onChange={(e) =>
                    setInspectorItem((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                  ALT TEXT / CAPTION
                </label>
                <textarea
                  rows={2}
                  value={inspectorItem.alt_text || inspectorItem.caption || ""}
                  onChange={(e) =>
                    setInspectorItem((p) => ({
                      ...p,
                      alt_text: e.target.value,
                      caption: e.target.value,
                    }))
                  }
                  placeholder="Describe this image for accessibility and captions..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                    PHOTOGRAPHER CREDIT
                  </label>
                  <input
                    type="text"
                    value={inspectorItem.credit || ""}
                    onChange={(e) =>
                      setInspectorItem((p) => ({ ...p, credit: e.target.value }))
                    }
                    placeholder="e.g. Juan Dela Cruz / Binary"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                    CATEGORY / ALBUM
                  </label>
                  <select
                    value={inspectorItem.album_name || ""}
                    onChange={(e) =>
                      setInspectorItem((p) => ({
                        ...p,
                        album_name: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  >
                    <option value="">General Vault</option>
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0] dark:border-neutral-800">
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 cursor-pointer">
                  <div>
                    <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                      Show in Public Gallery
                    </span>
                    <span className="text-xs text-neutral-500">
                      Sync this asset to the public Gallery showcase
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={inspectorItem.is_public !== false}
                    onChange={(e) =>
                      setInspectorItem((p) => ({
                        ...p,
                        is_public: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#7A1324] rounded"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 cursor-pointer">
                  <div>
                    <span className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                      <Sparkles size={12} className="text-[#7A1324]" />
                      Featured Spotlight
                    </span>
                    <span className="text-xs text-neutral-500">
                      Pin as a featured newsroom visual
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(inspectorItem.is_featured)}
                    onChange={(e) =>
                      setInspectorItem((p) => ({
                        ...p,
                        is_featured: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#7A1324] rounded"
                  />
                </label>
              </div>

              {/* Usage References */}
              {(usageMap[inspectorItem.file_url]?.length || 0) > 0 && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    REFERENCED IN ({usageMap[inspectorItem.file_url].length})
                  </span>
                  <ul className="text-xs text-amber-900 dark:text-amber-200 list-disc list-inside space-y-0.5">
                    {usageMap[inspectorItem.file_url].map((refLabel, i) => (
                      <li key={i} className="truncate">
                        {refLabel}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Footer */}
              <div className="pt-4 border-t border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between gap-2">
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(inspectorItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/50"
                  >
                    <Trash2 size={13} />
                    DELETE ASSET
                  </button>
                ) : (
                  <div />
                )}

                {canManage && (
                  <button
                    type="submit"
                    disabled={savingMeta}
                    className={ADMIN_PRIMARY_BTN_CLASS}
                  >
                    {savingMeta ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    SAVE CHANGES
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
                  Delete Media Asset?
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                  This will permanently remove{" "}
                  <strong className="text-neutral-900 dark:text-white">
                    {deleteTarget.title || deleteTarget.file_name}
                  </strong>{" "}
                  from Supabase Storage and the media database.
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
                onClick={handleConfirmDelete}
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

      {/* Bulk Delete Confirmation Modal */}
      {bulkDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
                  Delete {selectedIds.length} Selected Assets?
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                  This will permanently remove all selected files from Supabase Storage and the media database.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                {deleting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                DELETE ALL ({selectedIds.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
