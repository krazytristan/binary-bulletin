import { useEffect, useState, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import SmartImage from "../../components/SmartImage";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import { Plus, Edit2, Trash2, X, Image as ImageIcon, Loader2 } from "lucide-react";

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

  const [form, setForm] = useState({
    title: "",
    content: "",
    image: null,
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
    setForm({ title: "", content: "", image: null });
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="bg-white border-2 border-[#20232A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A1424]">
            Newsroom Desk &bull; Campus Advisories
          </p>
          <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase">
            Official Announcements
          </h2>
          <p className="text-xs text-gray-600 mt-1">
            Create and manage verified campus notices, memoranda, and public updates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 bg-[#7A1424] hover:bg-[#A52A36] text-white px-5 py-3 text-xs font-bold uppercase tracking-widest transition shrink-0"
        >
          <Plus size={16} />
          New Announcement
        </button>
      </div>

      {/* LISTING */}
      {fetching ? (
        <div className="bg-white border-2 border-[#20232A] p-12 flex justify-center">
          <Loader2 className="animate-spin text-[#7A1424]" size={32} />
        </div>
      ) : announcements.length === 0 ? (
        <div className="bg-white border-2 border-[#20232A] p-12 text-center font-serif italic text-gray-500">
          No announcements published yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {announcements.map((a) => (
            <div key={a.id} className="bg-white border-2 border-[#20232A] overflow-hidden flex flex-col group hover:border-[#7A1424] transition">
              <div className="relative h-48 bg-[#F5F3EF] border-b border-gray-200">
                <SmartImage
                  src={a.image_url}
                  alt={a.title}
                  mode="card"
                  fit="auto"
                  containerClassName="h-48"
                  fallbackLabel="No Featured Image"
                />
                <div className="absolute top-3 right-3 flex gap-2 z-10">
                  <button onClick={() => handleEdit(a)} className="p-2.5 bg-white/95 border border-[#20232A] text-[#7A1424] hover:bg-[#7A1424] hover:text-white transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center" aria-label="Edit announcement">
                    <Edit2 size={15} />
                  </button>
                  <button onClick={() => handleDelete(a.id)} className="p-2.5 bg-white/95 border border-[#20232A] text-red-700 hover:bg-red-700 hover:text-white transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center" aria-label="Delete announcement">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424] mb-2">
                  {new Date(a.created_at).toLocaleDateString(undefined, { dateStyle: 'long' })}
                </span>
                <h3 className="font-serif font-bold text-[#20232A] text-lg mb-2 line-clamp-2">{a.title}</h3>
                <p className="text-gray-600 text-xs line-clamp-3 flex-1 leading-relaxed">{a.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
          <div className="bg-white rounded-t-xl sm:rounded-none w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            
            <div className="flex justify-between items-center p-4 sm:p-6 border-b shrink-0">
              <h2 className="text-lg sm:text-xl font-bold text-gray-800">
                {editing ? "Edit Announcement" : "Create Announcement"}
              </h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600 p-2 min-w-[40px] min-h-[40px] flex items-center justify-center" aria-label="Close modal"><X /></button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full border-gray-200 border p-3 rounded-none focus:ring-2 focus:ring-black outline-none transition-all"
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
                  className="w-full border-gray-200 border p-3 rounded-none focus:ring-2 focus:ring-black outline-none transition-all resize-none"
                  placeholder="Write the announcement details here..."
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Featured Image</label>
                <div 
                  onClick={() => fileInputRef.current.click()}
                  className="border-2 border-dashed border-gray-200 rounded-none p-4 flex flex-col items-center justify-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-all"
                >
                  {preview ? (
                    <SmartImage
                      src={preview}
                      alt="Announcement visual preview"
                      mode="preview"
                      fit="contain"
                      showDimensionsBadge
                      containerClassName="h-44 w-full bg-gray-50"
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
                  className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-none font-bold transition-all min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-4 py-3 bg-[#7A1424] hover:bg-gray-800 text-white rounded-none font-bold transition-all flex items-center justify-center gap-2 shadow-red-100 min-h-[44px]"
                >
                  {loading && <Loader2 size={18} className="animate-spin" />}
                  {editing ? "Update Post" : "Publish Post"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}