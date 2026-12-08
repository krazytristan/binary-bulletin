import React, { useEffect, useState, useCallback } from "react";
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
import ResponsiveModal from "../../components/ResponsiveModal";
import {
  Upload,
  Search,
  Trash2,
  Copy,
  Edit3,
  Folder,
  AlertTriangle,
  CheckCircle2,
  Eye,
  RefreshCw,
  ExternalLink,
  Check,
  X,
  Globe,
  Lock,
  Loader2,
} from "lucide-react";

const BUCKETS = ["articles", "events", "pubmats", "avatars"];

function extractStorageLocation(item) {
  if (!item) return { bucket: null, path: null };
  const rawUrl = item.file_url || "";
  // Match Supabase public or signed storage URLs: /storage/v1/object/<public|sign>/<bucket>/<path>
  const match = rawUrl.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/);
  if (match) {
    return {
      bucket: decodeURIComponent(match[1]),
      path: decodeURIComponent(match[2]),
    };
  }
  const bucket = item.bucket || item.folder || "articles";
  let path = item.storage_path || item.file_name || "";
  if (path.startsWith(`${bucket}/`)) {
    path = path.slice(bucket.length + 1);
  }
  return { bucket, path: path || null };
}

export default function MediaLibrary() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageMedia");
  const canDelete = hasPermission(role, "deleteMedia");

  const [mediaRecords, setMediaRecords] = useState([]);
  const [bucketFiles, setBucketFiles] = useState([]);
  const [usageMap, setUsageMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [selectedFolder, setSelectedFolder] = useState("all");
  const [uploadBucket, setUploadBucket] = useState("articles");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewItem, setPreviewItem] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [lastSelectedId, setLastSelectedId] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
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

  useEffect(() => {
    setSelectedIds([]);
    setLastSelectedId(null);
  }, [selectedFolder, searchQuery]);

  // Merge DB media records + undiscovered bucket items
  const dbUrls = new Set(mediaRecords.map((m) => m.file_url));
  const combinedItems = [
    ...mediaRecords.map((m) => ({
      ...m,
      folder: m.folder || "articles",
    })),
    ...bucketFiles.filter((bf) => !dbUrls.has(bf.file_url)),
  ];

  const filteredItems = combinedItems.filter((item) => {
    if (selectedFolder !== "all" && item.folder !== selectedFolder)
      return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${item.title || ""} ${item.file_name || ""} ${item.caption || ""} ${item.credit || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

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

  const handleMultiUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !canManage) return;

    setUploading(true);
    let successCount = 0;
    const rejectedMessages = [];
    try {
      for (const file of files) {
        const validation = await validateImageFile(file);
        if (!validation.valid) {
          rejectedMessages.push(`${file.name}: ${validation.error}`);
          continue;
        }

        // Duplicate image detection via SHA-256 hash or matching filename & size
        const contentHash = await computeFileHash(file);
        const duplicate = mediaRecords.find(
          (m) =>
            (contentHash && m.content_hash === contentHash) ||
            (m.file_name === file.name && Number(m.file_size) === Number(file.size))
        );
        if (duplicate) {
          rejectedMessages.push(`${file.name}: Duplicate image already exists in Media Library.`);
          continue;
        }

        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const baseId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const cleanName = `${baseId}.${ext}`;

        // Preserve original file intact without altering dimensions or quality
        const { error: upErr } = await supabase.storage
          .from(uploadBucket)
          .upload(cleanName, file);
        if (upErr) throw upErr;

        const {
          data: { publicUrl },
        } = supabase.storage.from(uploadBucket).getPublicUrl(cleanName);

        // Generate a proportional thumbnail separately for faster grid loading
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
          action: `Uploaded ${successCount} original image(s) with thumbnails to "${uploadBucket}"`,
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
          `Uploaded ${successCount}; skipped ${rejectedMessages.length} invalid file(s).`
        );
      } else if (successCount > 0) {
        showToast(
          "success",
          `Uploaded ${successCount} original image(s) with proportional thumbnails.`
        );
      }
      loadMedia();
    } catch (err) {
      showToast("error", err.message || "Media upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!editItem) return;
    try {
      if (editItem.isStorageOnly) {
        // Register into media table
        const { error } = await supabase.from("media").insert({
          file_name: editItem.file_name,
          file_url: editItem.file_url,
          uploaded_by: user?.id || null,
          title: editItem.title || editItem.file_name,
          caption: editItem.caption || null,
          credit: editItem.credit || null,
          alt_text: editItem.alt_text || null,
          folder: editItem.folder || "articles",
        });
        if (error) throw error;
      } else {
        const updatePayload = {
          title: editItem.title || null,
          caption: editItem.caption || null,
          credit: editItem.credit || null,
          alt_text: editItem.alt_text || null,
          folder: editItem.folder || "articles",
          is_public: editItem.is_public !== false,
        };
        let { error } = await supabase
          .from("media")
          .update(updatePayload)
          .eq("id", editItem.id);
        // Graceful fallback if is_public column has not been added to media table yet
        if (error && /is_public/i.test(error.message || "")) {
          const { is_public: _omit, ...fallbackPayload } = updatePayload;
          const retry = await supabase
            .from("media")
            .update(fallbackPayload)
            .eq("id", editItem.id);
          error = retry.error;
        }
        if (error) throw error;
      }
      showToast("success", "Media attribution & metadata saved.");
      setEditItem(null);
      loadMedia();
    } catch (err) {
      showToast(
        "error",
        err.message ||
          "Extended metadata requires running 001_editorial_cms_upgrade.sql."
      );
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
        console.info("[MediaLibrary] storage.remove:", [bucket, path]);
        const { data: storageData, error: storageErr } = await supabase.storage
          .from(bucket)
          .remove([path]);
        if (storageErr) {
          throw new Error(
            `Storage delete failed (${bucket}/${path}): ${storageErr.message}`
          );
        }
        if (!storageData || storageData.length === 0) {
          throw new Error(
            `Storage delete blocked by Supabase Storage RLS (${bucket}/${path}). Enable DELETE policy on storage.objects for bucket "${bucket}".`
          );
        }
      }

      // Also remove generated thumbnail if stored in the same bucket
      if (target.thumbnail_url && target.thumbnail_url !== target.file_url) {
        const thumbLoc = extractStorageLocation({ file_url: target.thumbnail_url });
        if (thumbLoc.bucket && thumbLoc.path) {
          await supabase.storage.from(thumbLoc.bucket).remove([thumbLoc.path]);
        }
      }

      // 2. Delete metadata record from the media table
      if (!target.isStorageOnly && target.id) {
        const { data: deletedRows, error: dbErr } = await supabase
          .from("media")
          .delete()
          .eq("id", target.id)
          .select("id");
        if (dbErr) {
          if (dbErr.code === "23503") {
            throw new Error(
              "Cannot delete: this image is still referenced by another record."
            );
          }
          throw dbErr;
        }
        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            "Database delete returned 0 rows. Ensure the media DELETE RLS policy is enabled in Supabase."
          );
        }
      }

      // 3. Update local state immediately and close drawers/modals
      setMediaRecords((prev) =>
        prev.filter((m) => m.id !== target.id && m.file_url !== target.file_url)
      );
      setBucketFiles((prev) =>
        prev.filter((b) => b.id !== target.id && b.file_url !== target.file_url)
      );
      setDeleteTarget(null);
      if (previewItem?.id === target.id) setPreviewItem(null);
      if (editItem?.id === target.id) setEditItem(null);

      await logActivity({
        action: `Removed media file "${target.file_name || target.title}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "media",
        entityId: target.id,
      });

      showToast("success", "Media asset permanently deleted.");
      // Background sync to ensure clean state
      loadMedia();
    } catch (err) {
      showToast("error", err.message || "Could not remove asset.");
    } finally {
      setDeleting(false);
    }
  };

  const copyUrl = (url) => {
    navigator.clipboard?.writeText(url);
    showToast("success", "Image URL copied to clipboard.");
  };

  const toggleSelect = (rawId, shiftKey = false) => {
    const id = String(rawId);
    if (shiftKey && lastSelectedId) {
      const ids = filteredItems.map((it) => String(it.id));
      const start = ids.indexOf(String(lastSelectedId));
      const end = ids.indexOf(id);
      if (start !== -1 && end !== -1) {
        const [lo, hi] = start < end ? [start, end] : [end, start];
        const rangeIds = ids.slice(lo, hi + 1);
        setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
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
    filteredItems.length > 0 &&
    filteredItems.every((it) => selectedIds.includes(String(it.id)));

  const selectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
      setLastSelectedId(null);
    } else {
      setSelectedIds(filteredItems.map((it) => String(it.id)));
    }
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
      showToast("error", "Selected items are storage-only and have no database metadata record.");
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
        prev.map((m) => (dbIds.includes(m.id) ? { ...m, is_public: makePublic } : m))
      );
      showToast(
        "success",
        `Updated ${dbIds.length} item${dbIds.length === 1 ? "" : "s"} to ${makePublic ? "Public" : "Private"}.`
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
      // 1. Batch-remove physical files per Supabase Storage bucket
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
            if (!pathsByBucket[tLoc.bucket]) pathsByBucket[tLoc.bucket] = new Set();
            pathsByBucket[tLoc.bucket].add(tLoc.path);
          }
        }
      });

      for (const [bucket, pathSet] of Object.entries(pathsByBucket)) {
        const paths = Array.from(pathSet);
        if (paths.length > 0) {
          console.info("[MediaLibrary] storage.remove bulk:", [bucket, paths]);
          const { data: storageData, error: storageErr } = await supabase.storage
            .from(bucket)
            .remove(paths);
          if (storageErr) {
            throw new Error(`Storage bulk delete failed (${bucket}): ${storageErr.message}`);
          }
          if (!storageData || storageData.length === 0) {
            throw new Error(
              `Storage bulk delete blocked by Supabase Storage RLS on bucket "${bucket}". Enable DELETE policy on storage.objects.`
            );
          }
        }
      }

      // 2. Delete matching rows from the media table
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
            throw new Error("Some selected images are still referenced by another record.");
          }
          throw dbErr;
        }
        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            "Database bulk delete returned 0 rows. Ensure the media DELETE RLS policy is enabled in Supabase."
          );
        }
      }

      // 3. Immediately filter out of local React state & reset selection
      const deletedUrls = new Set(selectedItems.map((it) => it.file_url));
      const deletedIdSet = new Set(selectedIds);
      setMediaRecords((prev) =>
        prev.filter((m) => !deletedIdSet.has(String(m.id)) && !deletedUrls.has(m.file_url))
      );
      setBucketFiles((prev) =>
        prev.filter((b) => !deletedIdSet.has(String(b.id)) && !deletedUrls.has(b.file_url))
      );
      if (previewItem && deletedIdSet.has(String(previewItem.id))) setPreviewItem(null);
      if (editItem && deletedIdSet.has(String(editItem.id))) setEditItem(null);

      await logActivity({
        action: `Bulk deleted ${selectedItems.length} media assets`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "media",
      });

      setBulkDeleteOpen(false);
      clearSelection();
      showToast("success", `Permanently deleted ${selectedItems.length} media assets.`);
      loadMedia();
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
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
            toast.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Media &amp; Issues &bull; Digital Assets
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Centralized Media Library
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Upload optimized photos, manage captions &amp; photojournalist
            credits, and verify usage before deletion.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0">
            <select
              value={uploadBucket}
              onChange={(e) => setUploadBucket(e.target.value)}
              className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 text-[#1A1A1A] dark:text-neutral-200 font-mono text-xs font-bold uppercase tracking-wider px-3 py-2.5 rounded"
            >
              {BUCKETS.map((b) => (
                <option key={b} value={b}>
                  Folder: {b}
                </option>
              ))}
            </select>

            <label className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer">
              <Upload className="w-4 h-4" />
              {uploading ? "Uploading..." : "+ Upload Media"}
              <input
                type="file"
                multiple
                accept={ACCEPTED_IMAGE_INPUT}
                onChange={handleMultiUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setSelectedFolder("all")}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 min-h-[38px] ${
              selectedFolder === "all"
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            All ({combinedItems.length})
          </button>
          {BUCKETS.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setSelectedFolder(b)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold capitalize whitespace-nowrap shrink-0 min-h-[38px] ${
                selectedFolder === b
                  ? "bg-[#7A1324] text-white"
                  : "bg-white border border-slate-200 text-slate-600"
              }`}
            >
              <Folder className="w-3 h-3" />
              {b}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {filteredItems.length > 0 && (
            <button
              type="button"
              onClick={selectAllVisible}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border font-mono text-xs uppercase tracking-wider whitespace-nowrap min-h-[40px] transition-colors ${
                allVisibleSelected
                  ? "bg-[#7A1324] text-white border-[#7A1324] font-bold"
                  : "bg-white border-slate-200 text-slate-700 hover:border-[#7A1324]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border ${
                  allVisibleSelected
                    ? "bg-white text-[#7A1324] border-white"
                    : "border-slate-300"
                }`}
              >
                {allVisibleSelected && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              Select All ({filteredItems.length})
            </button>
          )}
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search filename, caption, credit..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg min-h-[40px]"
            />
          </div>
          <button
            type="button"
            onClick={loadMedia}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
            title="Refresh"
            aria-label="Refresh media library"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Media Grid */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 text-center text-xs text-slate-500">
          Scanning Supabase Storage &amp; media registry...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 text-center text-xs text-slate-500">
          No media assets found in this folder.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {filteredItems.map((item) => {
            const refs = usageMap[item.file_url] || [];
            const isSelected = selectedIds.includes(String(item.id));
            const extLabel = (item.mime_type?.split("/")[1] || item.file_name?.split(".").pop() || "IMG").toUpperCase();
            const dateLabel = item.created_at
              ? new Date(item.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
              : "Stored";

            return (
              <div
                key={item.id}
                className={`overflow-hidden flex flex-col group transition relative bg-white dark:bg-[#18181B] border ${
                  isSelected
                    ? "ring-2 ring-[#7A1324] border-[#7A1324]"
                    : "border-[#E5E2DC] dark:border-neutral-800 hover:border-[#7A1324]/60"
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3F1EC] dark:bg-[#141416]">
                  <img
                    src={item.thumbnail_url || item.file_url}
                    alt={item.alt_text || item.file_name}
                    onClick={() => setPreviewItem(item)}
                    className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03] cursor-pointer"
                  />

                  {isSelected && (
                    <div className="absolute inset-0 bg-[#7A1324]/15 pointer-events-none" />
                  )}

                  {/* Multi-Select Checkbox */}
                  <button
                    type="button"
                    aria-label={isSelected ? "Deselect media item" : "Select media item"}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(item.id, e.shiftKey);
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

                  <span className="absolute bottom-2 right-2 text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 bg-slate-900/80 text-white">
                    {item.folder}
                  </span>
                  {item.width && item.height && (
                    <span className="absolute bottom-2 left-2 text-[9px] font-mono px-1.5 py-0.5 bg-slate-900/80 text-white tabular-nums">
                      {item.width}&times;{item.height}
                    </span>
                  )}
                  {refs.length > 0 && (
                    <span className="absolute top-2.5 right-2.5 text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 bg-emerald-600 text-white">
                      In Use ({refs.length})
                    </span>
                  )}
                </div>

                <div className="p-3 border-t border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#18181B] flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="truncate font-medium text-sm text-slate-900 dark:text-white">
                      {item.title || item.file_name}
                    </p>
                    <p className="font-mono text-xs text-neutral-500 truncate mt-0.5 tabular-nums">
                      {extLabel} &bull; {dateLabel}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        title="Preview"
                        aria-label="Preview media"
                        className="p-1.5 text-slate-500 hover:text-[#7A1324] min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => copyUrl(item.file_url)}
                        title="Copy URL"
                        aria-label="Copy URL"
                        className="p-1.5 text-slate-500 hover:text-[#7A1324] min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:bg-slate-50"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setEditItem({ ...item })}
                          title="Edit Attribution"
                          aria-label="Edit attribution"
                          className="p-1.5 text-slate-500 hover:text-[#7A1324] min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete"
                        aria-label="Delete media"
                        className="p-1.5 text-red-500 hover:text-red-700 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      <ResponsiveModal
        isOpen={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title || previewItem?.file_name}
        subtitle="Media Preview"
        maxWidthClass="max-w-2xl"
        headerActions={
          previewItem && (
            <a
              href={previewItem.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A1324] hover:underline whitespace-nowrap"
            >
              Open Original <ExternalLink className="w-3 h-3" />
            </a>
          )
        }
      >
        {previewItem && (
          <div className="space-y-3">
            <div className="bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 flex items-center justify-center overflow-hidden p-2">
              <img
                src={previewItem.file_url}
                alt={previewItem.alt_text || previewItem.file_name}
                className="max-h-[80vh] w-auto object-contain"
              />
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              {previewItem.file_size && (
                <p>
                  <strong>Original Size:</strong> {formatFileSize(previewItem.file_size)}
                  {previewItem.mime_type ? ` (${previewItem.mime_type})` : ""}
                </p>
              )}
              {previewItem.caption && (
                <p>
                  <strong>Caption:</strong> {previewItem.caption}
                </p>
              )}
              {previewItem.credit && (
                <p>
                  <strong>Credit:</strong> {previewItem.credit}
                </p>
              )}
              {(usageMap[previewItem.file_url] || []).length > 0 && (
                <p className="text-emerald-700 font-semibold">
                  Referenced in: {usageMap[previewItem.file_url].join(", ")}
                </p>
              )}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Edit Metadata Modal */}
      <ResponsiveModal
        isOpen={Boolean(editItem)}
        onClose={() => setEditItem(null)}
        title="Edit Image Metadata & Attribution"
        subtitle="Media Library"
        maxWidthClass="max-w-md"
      >
        {editItem && (
          <form onSubmit={handleSaveMetadata} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Title
              </label>
              <input
                type="text"
                value={editItem.title || ""}
                onChange={(e) =>
                  setEditItem((p) => ({ ...p, title: e.target.value }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Caption
              </label>
              <textarea
                rows={2}
                value={editItem.caption || ""}
                onChange={(e) =>
                  setEditItem((p) => ({ ...p, caption: e.target.value }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Credit / Copyright Attribution
              </label>
              <input
                type="text"
                value={editItem.credit || ""}
                onChange={(e) =>
                  setEditItem((p) => ({ ...p, credit: e.target.value }))
                }
                placeholder="Photo by [Name] / The Binary Bulletin"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Alt Text (Accessibility)
              </label>
              <input
                type="text"
                value={editItem.alt_text || ""}
                onChange={(e) =>
                  setEditItem((p) => ({ ...p, alt_text: e.target.value }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
              <div>
                <span className="block font-bold text-slate-800 text-xs">
                  Show in Public Gallery
                </span>
                <span className="block text-[11px] text-slate-500">
                  Allow this photo to appear in the public Photojournalism Gallery.
                </span>
              </div>
              <input
                type="checkbox"
                checked={editItem.is_public !== false}
                onChange={(e) =>
                  setEditItem((p) => ({ ...p, is_public: e.target.checked }))
                }
                className="w-4 h-4 accent-[#7A1324]"
              />
            </label>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-200 font-bold text-slate-600 min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#7A1324] text-white font-bold hover:bg-[#A52A36] min-h-[42px]"
              >
                Save Metadata
              </button>
            </div>
          </form>
        )}
      </ResponsiveModal>

      {/* Safe Delete Confirmation Modal */}
      <ResponsiveModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Media File?"
        subtitle="Confirm Removal"
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <>
            {(usageMap[deleteTarget.file_url] || []).length > 0 ? (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-[#7A1324] mb-4">
                <p className="font-bold flex items-center gap-1.5 mb-1">
                  <AlertTriangle className="w-4 h-4" /> Warning: Currently Used
                  in Published/Saved Content
                </p>
                <ul className="list-disc ml-4 space-y-0.5">
                  {usageMap[deleteTarget.file_url].map((ref, i) => (
                    <li key={i}>{ref}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-600 mb-4">
                This file is not currently linked to any article, event,
                announcement, or gallery album.
              </p>
            )}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50 min-h-[42px]"
              >
                {deleting
                  ? "Deleting..."
                  : (usageMap[deleteTarget.file_url] || []).length > 0
                    ? "Confirm Delete Anyway"
                    : "Delete Media"}
              </button>
            </div>
          </>
        )}
      </ResponsiveModal>

      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#18181B] text-white border border-neutral-700 shadow-xl px-5 py-3 flex flex-wrap items-center gap-3 sm:gap-4 max-w-[94vw]">
          <span className="font-mono text-xs font-bold uppercase tracking-wider tabular-nums text-white whitespace-nowrap">
            {selectedIds.length} {selectedIds.length === 1 ? "ITEM" : "ITEMS"} SELECTED
          </span>

          <div className="flex items-center gap-2">
            {canManage && (
              <>
                <button
                  type="button"
                  disabled={bulkUpdating}
                  onClick={() => handleBulkTogglePublic(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-700 hover:border-white text-[11px] font-mono uppercase tracking-wider transition-colors disabled:opacity-50"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Set Public</span>
                </button>
                <button
                  type="button"
                  disabled={bulkUpdating}
                  onClick={() => handleBulkTogglePublic(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-700 hover:border-white text-[11px] font-mono uppercase tracking-wider transition-colors disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Set Private</span>
                </button>
              </>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#7A1324] hover:bg-[#A52A36] text-white text-xs font-mono font-bold uppercase tracking-wider transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected
              </button>
            )}

            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear selection"
              title="Clear selection"
              className="p-1.5 border border-neutral-700 hover:border-white text-neutral-300 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Atomic Bulk Delete Confirmation Modal */}
      <ResponsiveModal
        isOpen={bulkDeleteOpen}
        onClose={() => !deleting && setBulkDeleteOpen(false)}
        title="Delete Selected Media?"
        subtitle="Confirm Bulk Removal"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-700 leading-relaxed">
            Permanently delete{" "}
            <strong className="text-[#7A1324]">{selectedIds.length}</strong>{" "}
            selected media file{selectedIds.length === 1 ? "" : "s"} from
            storage and the database? This cannot be undone.
          </p>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setBulkDeleteOpen(false)}
              className="px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 min-h-[42px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleBulkDelete}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7A1324] text-white text-xs font-bold hover:bg-[#5E0E1B] disabled:opacity-50 min-h-[42px]"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {deleting ? "Deleting..." : `Delete ${selectedIds.length} Selected`}
            </button>
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
}
