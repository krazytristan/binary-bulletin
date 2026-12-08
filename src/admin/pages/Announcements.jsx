import { useEffect, useState, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import ResponsiveModal from "../../components/ResponsiveModal";
import RichTextEditor from "../../components/RichTextEditor";
import {
  AdminPageHeader,
  AdminModal,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import {
  Plus,
  Edit2,
  Trash2,
  Image as ImageIcon,
  Loader2,
  Eye,
  ArrowLeft,
  Save,
  Send,
  CloudUpload,
  FolderOpen,
  X,
  Link as LinkIcon,
  Pin,
} from "lucide-react";

const ANNOUNCEMENT_CATEGORIES = [
  "Academic",
  "Administrative",
  "Student Affairs",
  "Campus Advisory",
  "Editorial Notice",
];

const PRIORITY_LEVELS = ["Normal", "Important", "Urgent Advisory"];

const EMPTY_FORM = {
  title: "",
  summary: "",
  content: "",
  image: null,
  image_url: "",
  status: "published",
  priority: "Normal",
  effective_date: "",
  pinned: false,
  category: "Campus Advisory",
  issuing_office: "AMA Computer College Lipa Campus",
  reference_no: "",
  attachment_url: "",
};

export default function AdminAnnouncements() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "deleteArticles");
  const canCreateOrEdit = hasPermission(role, "createArticle");

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [preview, setPreview] = useState(null);
  const [imageError, setImageError] = useState("");
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const [previewNotice, setPreviewNotice] = useState(null);

  // Media library picker
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaAssets, setMediaAssets] = useState([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const fetchAnnouncements = async () => {
    setFetching(true);
    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error) setAnnouncements(data || []);
    setFetching(false);
  };

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setIsDirty(true);
  };

  const handleImageFile = async (file) => {
    setImageError("");
    if (!file) return;

    const check = await validateImageFile(file);
    if (!check.valid) {
      setImageError(check.error);
      return;
    }

    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setForm((prev) => ({ ...prev, image: file }));
    setPreview(URL.createObjectURL(file));
    setIsDirty(true);
  };

  const uploadImage = async (file) => {
    if (!file) return null;
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `pubmat-${Date.now()}-${safeName}`;

    const { error } = await supabase.storage
      .from("pubmats")
      .upload(fileName, file, { contentType: file.type, cacheControl: "3600" });

    if (error) {
      console.error("Upload error:", error);
      return null;
    }

    const { data } = supabase.storage.from("pubmats").getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleSave = async (targetStatus) => {
    if (!form.title.trim() || !form.content.trim()) {
      return alert("Please enter both an announcement title and body content.");
    }

    setLoading(true);
    let imageUrl = form.image_url || editing?.image_url || null;

    if (form.image) {
      const uploadedUrl = await uploadImage(form.image);
      if (uploadedUrl) imageUrl = uploadedUrl;
    }

    const corePayload = {
      title: form.title.trim(),
      content: form.content,
      image_url: imageUrl,
    };

    const fullPayload = {
      ...corePayload,
      summary: form.summary.trim() || null,
      status: targetStatus || form.status,
      priority: form.priority,
      effective_date: form.effective_date || null,
      pinned: Boolean(form.pinned),
      category: form.category,
      issuing_office: form.issuing_office.trim() || null,
      reference_no: form.reference_no.trim() || null,
      attachment_url: form.attachment_url.trim() || null,
    };

    let res = editing
      ? await supabase
          .from("announcements")
          .update(fullPayload)
          .eq("id", editing.id)
      : await supabase.from("announcements").insert([fullPayload]);

    if (res.error && /column .* does not exist/i.test(res.error.message || "")) {
      res = editing
        ? await supabase
            .from("announcements")
            .update(corePayload)
            .eq("id", editing.id)
        : await supabase.from("announcements").insert([corePayload]);
    }

    if (res.error) {
      alert("Error saving announcement: " + res.error.message);
    } else {
      await logActivity({
        action: `${editing ? "Updated" : "Created"} announcement "${form.title}" (${targetStatus || form.status})`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "announcement",
      });
      setIsDirty(false);
      closeEditor();
      fetchAnnouncements();
    }
    setLoading(false);
  };

  const openCreate = () => {
    if (!canCreateOrEdit) return;
    setEditing(null);
    setForm({ ...EMPTY_FORM, status: "draft" });
    setPreview(null);
    setImageError("");
    setIsDirty(false);
    setEditorOpen(true);
  };

  const handleEdit = (item) => {
    if (!canCreateOrEdit) return;
    setEditing(item);
    setForm({
      title: item.title || "",
      summary: item.summary || "",
      content: item.content || "",
      image: null,
      image_url: item.image_url || "",
      status: item.status || "published",
      priority: item.priority || "Normal",
      effective_date: item.effective_date || "",
      pinned: Boolean(item.pinned),
      category: item.category || "Campus Advisory",
      issuing_office: item.issuing_office || "AMA Computer College Lipa Campus",
      reference_no: item.reference_no || "",
      attachment_url: item.attachment_url || "",
    });
    setPreview(item.image_url || null);
    setImageError("");
    setIsDirty(false);
    setEditorOpen(true);
  };

  const handleDelete = async (id) => {
    if (!canDelete) return alert("Your role does not permit deleting announcements.");
    if (!window.confirm("Are you sure you want to delete this? This action cannot be undone.")) return;

    const { error } = await supabase.from("announcements").delete().eq("id", id);
    if (!error) {
      await logActivity({
        action: `Deleted announcement #${id}`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "announcement",
        entityId: id,
      });
      fetchAnnouncements();
    }
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(null);
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(null);
    setForm(EMPTY_FORM);
    setIsDirty(false);
  };

  const openMediaPicker = async () => {
    setMediaPickerOpen(true);
    if (mediaAssets.length > 0) return;
    setLoadingMedia(true);
    const { data } = await supabase
      .from("media")
      .select("id, title, file_name, file_url, thumbnail_url")
      .order("created_at", { ascending: false })
      .limit(24);
    setMediaAssets(data || []);
    setLoadingMedia(false);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {editorOpen ? (
        /* ==================== STUDIO EDITOR VIEW ==================== */
        <div className="space-y-6">
          {/* Sticky Top Editor Bar */}
          <div className="sticky top-0 z-30 backdrop-blur-md bg-white/90 dark:bg-[#18181B]/90 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={closeEditor}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-[#7A1324] transition-colors"
              >
                <ArrowLeft size={14} />
                BACK TO ANNOUNCEMENTS
              </button>

              <span className="h-4 w-px bg-[#E2E8F0] dark:bg-neutral-700" />

              <span
                className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider ${
                  form.status === "published"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                }`}
              >
                {(form.status || "DRAFT").toUpperCase()}
              </span>

              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                {isDirty ? "• UNSAVED CHANGES" : "• ALL CHANGES SAVED"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPreviewNotice({
                    ...form,
                    image_url: preview || form.image_url || editing?.image_url,
                  })
                }
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <Eye size={14} />
                PREVIEW
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSave("draft")}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <Save size={14} />
                SAVE DRAFT
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSave("published")}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                {loading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Send size={14} />
                )}
                PUBLISH ANNOUNCEMENT
              </button>
            </div>
          </div>

          {/* Split-Pane Studio Grid (8 / 4) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Primary Writing Canvas */}
            <div className="lg:col-span-8 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-6 sm:p-8 space-y-6">
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  OFFICIAL NOTICE HEADLINE *
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  placeholder="Enter official announcement headline..."
                  className="w-full text-3xl sm:text-4xl font-serif font-bold tracking-tight text-[#1A1A1A] dark:text-white bg-transparent border-0 border-b border-[#E2E8F0] dark:border-neutral-800 pb-3 focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  SUBTITLE / SUMMARY LEAD
                </label>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => updateField("summary", e.target.value)}
                  placeholder="Brief 1-sentence summary shown on notice cards..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 dark:bg-neutral-900/50 border border-[#E2E8F0] dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              {/* Cover / Poster Media Uploader (aspect-[4/3] + object-contain) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    NOTICE GRAPHIC / MEMORANDUM SCAN (AUTO-FIT)
                  </label>
                  <div className="flex items-center gap-3">
                    {preview && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreview(null);
                          setForm((p) => ({ ...p, image: null, image_url: "" }));
                          setIsDirty(true);
                        }}
                        className="font-mono text-[10px] font-bold uppercase text-red-600 hover:underline"
                      >
                        REMOVE GRAPHIC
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
                    setIsDraggingImg(true);
                  }}
                  onDragLeave={() => setIsDraggingImg(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingImg(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleImageFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`aspect-[4/3] w-full max-h-[420px] rounded-xl border-2 border-dashed overflow-hidden cursor-pointer flex items-center justify-center transition-colors ${
                    isDraggingImg
                      ? "border-[#7A1324] bg-[#7A1324]/5"
                      : "border-[#CBD5E1] dark:border-neutral-700 hover:border-[#7A1324] bg-[#F3F1EC] dark:bg-[#141416]"
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    hidden
                    accept={ACCEPTED_IMAGE_INPUT}
                    onChange={(e) => handleImageFile(e.target.files?.[0])}
                  />
                  {preview ? (
                    <img
                      src={preview}
                      alt="Announcement visual preview"
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <div className="text-center p-6 space-y-2">
                      <CloudUpload size={28} className="mx-auto text-[#7A1324]" />
                      <p className="font-serif font-bold text-sm text-neutral-800 dark:text-neutral-200">
                        Drag &amp; drop memo graphic or click to upload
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

              {/* Rich Content / Body Editor */}
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                  OFFICIAL NOTICE BODY *
                </label>
                <RichTextEditor
                  value={form.content}
                  onChange={(val) => updateField("content", val)}
                  onOpenMediaPicker={openMediaPicker}
                  rows={14}
                />
              </div>
            </div>

            {/* Right / Sticky Settings & Metadata Sidebar */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 self-start space-y-5">
              {/* Publishing & Priority Card */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-5 space-y-4">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] border-b border-[#E2E8F0] dark:border-neutral-800 pb-2.5">
                  Publishing &amp; Priority
                </h3>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    PUBLICATION STATUS
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => updateField("status", e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    PRIORITY / URGENCY LEVEL
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => updateField("priority", e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  >
                    {PRIORITY_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    EFFECTIVE / EXPIRY DATE
                  </label>
                  <input
                    type="date"
                    value={form.effective_date}
                    onChange={(e) => updateField("effective_date", e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  />
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                    <Pin size={12} className="text-[#7A1324]" />
                    Pin to Top Banner / Homepage
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(form.pinned)}
                    onChange={(e) => updateField("pinned", e.target.checked)}
                    className="h-4 w-4 accent-[#7A1324] rounded"
                  />
                </label>
              </div>

              {/* Classification & Attribution Card */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-5 space-y-4">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] border-b border-[#E2E8F0] dark:border-neutral-800 pb-2.5">
                  Classification &amp; Attribution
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
                    {ANNOUNCEMENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    ISSUING OFFICE / AUTHOR
                  </label>
                  <input
                    type="text"
                    value={form.issuing_office}
                    onChange={(e) => updateField("issuing_office", e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    REFERENCE NO.
                  </label>
                  <input
                    type="text"
                    placeholder="MEMO-2026-01"
                    value={form.reference_no}
                    onChange={(e) => updateField("reference_no", e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    ATTACHMENT / REFERENCE LINK
                  </label>
                  <div className="relative">
                    <LinkIcon
                      size={12}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                    />
                    <input
                      type="url"
                      placeholder="https://..."
                      value={form.attachment_url}
                      onChange={(e) => updateField("attachment_url", e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== LIST / GRID VIEW ==================== */
        <>
          <AdminPageHeader
            section="EDITORIAL"
            title="Official Announcements"
            subtitle="Create and manage verified campus notices, memoranda, and public updates."
            badge={`${announcements.length} Notices`}
            actions={
              canCreateOrEdit && (
                <button
                  type="button"
                  onClick={openCreate}
                  className={ADMIN_PRIMARY_BTN_CLASS}
                >
                  <Plus size={15} />
                  NEW ANNOUNCEMENT
                </button>
              )
            }
          />

          {fetching ? (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-12 flex justify-center">
              <Loader2 className="animate-spin text-[#7A1324]" size={32} />
            </div>
          ) : announcements.length === 0 ? (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-12 text-center font-serif italic text-gray-500">
              No announcements published yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden flex flex-col group hover:border-[#7A1324] transition"
                >
                  <div className="relative aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-center overflow-hidden">
                    {a.image_url ? (
                      <img
                        src={a.image_url}
                        alt={a.title}
                        className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        Text Bulletin
                      </span>
                    )}
                    <div className="absolute top-2.5 right-2.5 flex gap-1.5 z-10">
                      <button
                        type="button"
                        onClick={() => setPreviewNotice(a)}
                        className="p-2 bg-white/95 border border-[#E2E8F0] rounded-lg text-slate-700 hover:bg-[#7A1324] hover:text-white transition-colors"
                        aria-label="Preview Official Bulletin"
                      >
                        <Eye size={14} />
                      </button>
                      {canCreateOrEdit && (
                        <button
                          onClick={() => handleEdit(a)}
                          className="p-2 bg-white/95 border border-[#E2E8F0] rounded-lg text-[#7A1324] hover:bg-[#7A1324] hover:text-white transition-colors"
                          aria-label="Edit announcement"
                        >
                          <Edit2 size={14} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(a.id)}
                          className="p-2 bg-white/95 border border-[#E2E8F0] rounded-lg text-red-700 hover:bg-red-700 hover:text-white transition-colors"
                          aria-label="Delete announcement"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums text-[#7A1324] mb-1.5 block">
                        {new Date(a.created_at).toLocaleDateString(undefined, {
                          dateStyle: "medium",
                        })}
                      </span>
                      <h3 className="font-serif font-bold text-slate-900 dark:text-white text-sm line-clamp-2 min-h-[2.5rem] leading-snug">
                        {a.title}
                      </h3>
                    </div>
                    <p className="text-slate-500 dark:text-neutral-400 text-xs line-clamp-2 leading-relaxed">
                      {a.summary || a.content?.replace(/<[^>]+>/g, "")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Media Library Picker Modal */}
      {mediaPickerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-md"
          onClick={() => setMediaPickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
                Select Notice Graphic from Media Library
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
              {loadingMedia ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="animate-spin text-[#7A1324]" />
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {mediaAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          image: null,
                          image_url: asset.file_url,
                        }));
                        setPreview(asset.file_url);
                        setIsDirty(true);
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

      {/* PREVIEW OFFICIAL BULLETIN MODAL (Two-Column Glassmorphic Editorial Preview) */}
      <AdminModal
        isOpen={Boolean(previewNotice)}
        onClose={() => setPreviewNotice(null)}
        eyebrow="LIVE EDITORIAL PREVIEW"
        badge={
          !previewNotice?.id || previewNotice?.status === "draft"
            ? "UNSAVED DRAFT"
            : "PUBLISHED NOTICE"
        }
        title={previewNotice?.title || "Official Campus Bulletin Preview"}
        maxWidth="max-w-5xl"
        zIndex="z-[70]"
        footer={
          previewNotice && (
            <>
              <button
                type="button"
                onClick={() => setPreviewNotice(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                BACK TO EDITOR
              </button>
              {canCreateOrEdit && previewNotice.id && !editorOpen && (
                <button
                  type="button"
                  onClick={() => {
                    const target = previewNotice;
                    setPreviewNotice(null);
                    handleEdit(target);
                  }}
                  className={ADMIN_PRIMARY_BTN_CLASS}
                >
                  <Edit2 size={14} />
                  EDIT NOTICE
                </button>
              )}
            </>
          )
        }
      >
        {previewNotice && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl overflow-hidden flex items-center justify-center">
                {previewNotice.image_url ? (
                  <img
                    src={previewNotice.image_url}
                    alt={previewNotice.title}
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <div className="text-center space-y-1 text-neutral-400 p-4">
                    <ImageIcon size={24} className="mx-auto" />
                    <span className="block font-mono text-[10px] uppercase tracking-wider">
                      Text Bulletin (No Graphic)
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-slate-50/90 dark:bg-neutral-900/70 border border-[#E2E8F0] dark:border-white/10 p-4 grid grid-cols-2 gap-3 font-mono text-[10px] uppercase tracking-wider">
                <div>
                  <span className="block text-neutral-400 mb-0.5">STATUS</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {previewNotice.status ||
                      (previewNotice.id ? "PUBLISHED" : "DRAFT")}
                  </span>
                </div>
                <div>
                  <span className="block text-neutral-400 mb-0.5">
                    PRIORITY / URGENCY
                  </span>
                  <span className="font-bold text-[#7A1324] dark:text-rose-400">
                    {previewNotice.priority || "Normal"}
                  </span>
                </div>
                <div>
                  <span className="block text-neutral-400 mb-0.5">
                    EFFECTIVE DATE
                  </span>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    {previewNotice.effective_date ||
                      (previewNotice.created_at
                        ? new Date(previewNotice.created_at).toLocaleDateString()
                        : new Date().toLocaleDateString())}
                  </span>
                </div>
                <div>
                  <span className="block text-neutral-400 mb-0.5">
                    ISSUING OFFICE
                  </span>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate block">
                    {previewNotice.issuing_office || "AMACC Lipa"}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#FAF9F6] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl p-6 space-y-4">
              <div className="border-b border-[#E5E2DC] dark:border-white/10 pb-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-[#7A1324] dark:text-rose-400">
                    {previewNotice.category || "CAMPUS ADVISORY"}
                  </span>
                  <span className="text-neutral-400">&bull;</span>
                  <span className="text-neutral-500">
                    {previewNotice.reference_no || "MEMO-OFFICIAL"}
                  </span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1A1A] dark:text-white leading-tight">
                  {previewNotice.title || "Untitled Official Notice"}
                </h2>
                {previewNotice.summary && (
                  <p className="font-serif italic text-base text-neutral-600 dark:text-neutral-400">
                    {previewNotice.summary}
                  </p>
                )}
              </div>

              {/<[a-z][\s\S]*>/i.test(previewNotice.content || "") ? (
                <div
                  className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{
                    __html: previewNotice.content,
                  }}
                />
              ) : (
                <div className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 whitespace-pre-line">
                  {previewNotice.content || "No notice body provided yet."}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
