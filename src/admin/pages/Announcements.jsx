import { useEffect, useState, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import ResponsiveModal from "../../components/ResponsiveModal";
import {
  AdminPageHeader,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import { Plus, Edit2, Trash2, Image as ImageIcon, Loader2, Eye } from "lucide-react";

export default function AdminAnnouncements() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "deleteArticles");
  const canCreateOrEdit = hasPermission(role, "createArticle");

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [imageError, setImageError] = useState("");
  const [previewNotice, setPreviewNotice] = useState(null);

  const [form, setForm] = useState({
    title: "",
    content: "",
    image: null,
    priority: "Campus Notice",
    pinned: false,
    issuing_office: "AMA Computer College Lipa Campus",
    reference_no: "",
  });

  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  // 📥 FETCH DATA
  const fetchAnnouncements = async () => {
    setFetching(true);
    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error) setAnnouncements(data || []);
    setFetching(false);
  };

  // 🖼️ HANDLE IMAGE SELECTION (PREVIEW + VALIDATION)
  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    setImageError("");
    if (!file) return;

    const check = await validateImageFile(file);
    if (!check.valid) {
      setImageError(check.error);
      return;
    }

    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setForm({ ...form, image: file });
    setPreview(URL.createObjectURL(file));
  };

  // 📤 UPLOAD IMAGE (ORIGINAL PRESERVED)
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

  // 💾 SAVE / UPDATE
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.content) return alert("Please fill in all required fields.");

    setLoading(true);
    let imageUrl = editing?.image_url || null;

    if (form.image) {
      const uploadedUrl = await uploadImage(form.image);
      if (uploadedUrl) imageUrl = uploadedUrl;
    }

    const payload = {
      title: form.title,
      content: form.content,
      image_url: imageUrl,
    };

    const { error } = editing 
      ? await supabase.from("announcements").update(payload).eq("id", editing.id)
      : await supabase.from("announcements").insert([payload]);

    if (error) {
      alert("Error saving announcement");
    } else {
      await logActivity({
        action: `${editing ? "Updated" : "Created"} announcement "${form.title}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "announcement",
      });
      closeModal();
      fetchAnnouncements();
    }
    setLoading(false);
  };

  // ✏️ EDIT MODE
  const handleEdit = (item) => {
    if (!canCreateOrEdit) return;
    setEditing(item);
    setForm({ title: item.title, content: item.content, image: null });
    setPreview(item.image_url);
    setModalOpen(true);
  };

  // ❌ DELETE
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

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setPreview(null);
    setForm({
      title: "",
      content: "",
      image: null,
      priority: "Campus Notice",
      pinned: false,
      issuing_office: "AMA Computer College Lipa Campus",
      reference_no: "",
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* HEADER */}
      <AdminPageHeader
        section="EDITORIAL"
        title="Official Announcements"
        subtitle="Create and manage verified campus notices, memoranda, and public updates."
        badge={`${announcements.length} Notices`}
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Plus size={15} />
            New Announcement
          </button>
        }
      />

      {/* LISTING */}
      {fetching ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 flex justify-center">
          <Loader2 className="animate-spin text-[#7A1324]" size={32} />
        </div>
      ) : announcements.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 text-center font-serif italic text-gray-500">
          No announcements published yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {announcements.map((a) => (
            <div key={a.id} className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col group hover:border-[#7A1324] transition">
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
                  <button onClick={() => handleEdit(a)} className="p-2 bg-white/95 border border-[#E2E8F0] rounded-lg text-[#7A1324] hover:bg-[#7A1324] hover:text-white transition-colors" aria-label="Edit announcement">
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => handleDelete(a.id)} className="p-2 bg-white/95 border border-[#E2E8F0] rounded-lg text-red-700 hover:bg-red-700 hover:text-white transition-colors" aria-label="Delete announcement">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums text-[#7A1324] mb-1.5 block">
                    {new Date(a.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                  </span>
                  <h3 className="font-serif font-bold text-slate-900 dark:text-white text-sm line-clamp-2 min-h-[2.5rem] leading-snug">{a.title}</h3>
                </div>
                <p className="text-slate-500 dark:text-neutral-400 text-xs line-clamp-2 leading-relaxed">{a.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL */}
      <ResponsiveModal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit Announcement" : "Create Announcement"}
        subtitle="Campus Advisory"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full border-gray-200 border p-3 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none transition-all"
              placeholder="Enter a catchy title..."
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Content</label>
            <textarea
              required
              rows="5"
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full border-gray-200 border p-3 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none transition-all resize-none"
              placeholder="Write the announcement details here..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Priority Badge</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full border border-gray-200 p-2.5 rounded-lg text-xs font-semibold outline-none bg-white"
              >
                <option value="Campus Notice">Campus Notice</option>
                <option value="Urgent Advisory">Urgent Advisory</option>
                <option value="Academic Notice">Academic Notice</option>
                <option value="Org Update">Org Update</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Issuing Office</label>
              <input
                type="text"
                value={form.issuing_office}
                onChange={(e) => setForm({ ...form, issuing_office: e.target.value })}
                className="w-full border border-gray-200 p-2.5 rounded-lg text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Reference No.</label>
              <input
                type="text"
                placeholder="MEMO-2026-01"
                value={form.reference_no}
                onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                className="w-full border border-gray-200 p-2.5 rounded-lg text-xs font-mono outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.pinned)}
              onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              className="rounded border-gray-300 text-[#7A1324] focus:ring-[#7A1324]"
            />
            Pin to Top Advisory Banner
          </label>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Memo / Graphic (Auto-Fit)</label>
            <div 
              onClick={() => fileInputRef.current.click()}
              className="border border-[#E5E2DC] bg-[#F3F1EC] dark:bg-[#141416] p-4 flex flex-col items-center justify-center cursor-pointer hover:border-[#7A1324] transition-all"
            >
              {preview ? (
                <img
                  src={preview}
                  alt="Announcement visual preview"
                  className="w-full h-auto max-h-64 object-contain"
                />
              ) : (
                <>
                  <ImageIcon className="text-gray-400 mb-2" size={32} />
                  <span className="text-sm text-gray-500">Click to upload (JPG, JPEG, PNG, WebP)</span>
                </>
              )}
              <input
                type="file"
                ref={fileInputRef}
                hidden
                accept={ACCEPTED_IMAGE_INPUT}
                onChange={handleImageChange}
              />
            </div>
            {imageError && <p className="text-xs text-red-600 mt-1.5 font-medium">{imageError}</p>}
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 pt-4">
            <button
              type="button"
              onClick={closeModal}
              className="px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold transition-all min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setPreviewNotice({ ...form, image_url: preview || editing?.image_url })}
              className="px-4 py-3 border border-[#E2E8F0] bg-white hover:border-[#7A1324] text-[#1A1A1A] hover:text-[#7A1324] rounded-lg font-mono text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 min-h-[44px]"
            >
              <Eye size={15} /> Preview Official Bulletin
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-3 bg-[#7A1324] hover:bg-[#5E0E1B] text-white rounded-lg font-bold transition-all flex items-center justify-center gap-2 min-h-[44px]"
            >
              {loading && <Loader2 size={18} className="animate-spin" />}
              {editing ? "Update Post" : "Publish Post"}
            </button>
          </div>
        </form>
      </ResponsiveModal>

      {/* PREVIEW OFFICIAL BULLETIN MODAL (Two-Column Editorial Layout) */}
      <ResponsiveModal
        isOpen={Boolean(previewNotice)}
        onClose={() => setPreviewNotice(null)}
        title="Official Campus Bulletin Preview"
        subtitle="EDITORIAL • TWO-COLUMN DOCUMENT LAYOUT"
        maxWidthClass="max-w-4xl"
        zIndexClass="z-[70]"
        footer={
          previewNotice && (
            <>
              <button
                type="button"
                onClick={() => setPreviewNotice(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                CLOSE PREVIEW
              </button>
              {canCreateOrEdit && previewNotice.id && (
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
            {/* Left Column (lg:col-span-5): Auto-Fit Notice Graphic & Metadata Card */}
            <div className="lg:col-span-5 space-y-4">
              <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl p-2 flex items-center justify-center overflow-hidden">
                {previewNotice.image_url ? (
                  <img
                    src={previewNotice.image_url}
                    alt={previewNotice.title}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center space-y-1 text-neutral-400">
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
                    {previewNotice.id ? "PUBLISHED" : "DRAFT PREVIEW"}
                  </span>
                </div>
                <div>
                  <span className="block text-neutral-400 mb-0.5">
                    PRIORITY / URGENCY
                  </span>
                  <span className="font-bold text-[#7A1324] dark:text-rose-400">
                    {previewNotice.priority || "Campus Notice"}
                  </span>
                </div>
                <div>
                  <span className="block text-neutral-400 mb-0.5">
                    EFFECTIVE DATE
                  </span>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    {previewNotice.created_at
                      ? new Date(previewNotice.created_at).toLocaleDateString()
                      : new Date().toLocaleDateString()}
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

            {/* Right Column (lg:col-span-7): Official Notice Reading Pane */}
            <div className="lg:col-span-7 bg-[#FAF9F6]/90 dark:bg-[#141416]/90 border border-[#E5E2DC] dark:border-white/10 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="border-b border-[#E5E2DC] dark:border-white/10 pb-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-[#7A1324] dark:text-rose-400">
                    {previewNotice.priority || "CAMPUS NOTICE"}
                  </span>
                  <span className="text-neutral-400">&bull;</span>
                  <span className="text-neutral-500">
                    {previewNotice.reference_no || "MEMO-OFFICIAL"}
                  </span>
                </div>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-[#1A1A1A] dark:text-white leading-snug">
                  {previewNotice.title || "Untitled Official Notice"}
                </h2>
              </div>

              <div className="font-sans text-base leading-[1.75] text-[#2A2A2A] dark:text-neutral-200 whitespace-pre-line">
                {previewNotice.content || "No notice body provided yet."}
              </div>
            </div>
          </div>
        )}
      </ResponsiveModal>
    </div>
  );
}