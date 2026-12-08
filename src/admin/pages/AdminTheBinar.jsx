import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import { Trash2, Plus, Video, Link as LinkIcon, Loader2, Eye } from "lucide-react";
import ResponsiveModal from "../../components/ResponsiveModal";
import AdminPreviewModal from "../components/AdminPreviewModal";
import { AdminPageHeader, ADMIN_PRIMARY_BTN_CLASS } from "../components/AdminUI";

export default function AdminTheBinar() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "deleteArticles");

  const [videos, setVideos] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  const [form, setForm] = useState({
    title: "",
    excerpt: "",
    content: "",
    author_name: "",
    video_url: "",
  });

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [previewVideoItem, setPreviewVideoItem] = useState(null);

  useEffect(() => {
    fetchVideos();
  }, []);

  const fetchVideos = async () => {
    setFetching(true);
    const { data } = await supabase
      .from("videos")
      .select("*")
      .order("created_at", { ascending: false });
    setVideos(data || []);
    setFetching(false);
  };

  // 🎥 IMPROVED YOUTUBE LOGIC
  const getYouTubeEmbed = (url) => {
    if (!url) return "";
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    const id = (match && match[2].length === 11) ? match[2] : null;
    return id ? `https://www.youtube.com/embed/${id}` : null;
  };

  const isYouTube = (url) => url?.includes("youtube.com") || url?.includes("youtu.be");

  // 🎥 FILE SELECT
  const handleFile = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    
    // Cleanup previous preview memory
    if (preview) URL.revokeObjectURL(preview);

    setFile(f);
    setPreview(URL.createObjectURL(f));
    setForm({ ...form, video_url: "" }); // Clear URL if file is chosen
  };

  // 🚀 UPLOAD
  const uploadVideo = async () => {
    if (!file) return form.video_url;

    const name = `${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("articles").upload(name, file);

    if (error) {
      console.error("UPLOAD ERROR:", error);
      return null;
    }

    const { data } = supabase.storage.from("articles").getPublicUrl(name);
    return data.publicUrl;
  };

  // 💾 SAVE
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title) return alert("Title required");

    setLoading(true);
    try {
      const finalUrl = await uploadVideo();

      if (!finalUrl && !form.video_url) {
        alert("Please upload a video OR provide a video link");
        setLoading(false);
        return;
      }

      const payload = {
        title: form.title,
        excerpt: form.excerpt,
        content: form.content,
        author_name: form.author_name,
        video_url: finalUrl,
        video_type: file ? "file" : "link",
      };

      const { error } = await supabase.from("videos").insert([payload]);

      if (error) throw error;

      await logActivity({
        action: `Added video broadcast "${form.title}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "video",
      });

      // Reset
      setForm({ title: "", excerpt: "", content: "", author_name: "", video_url: "" });
      setFile(null);
      setPreview("");
      setModalOpen(false);
      fetchVideos();
    } catch (err) {
      console.error(err);
      alert("Error saving video");
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!canDelete) {
      alert("Your role does not permit deleting videos.");
      setDeleteId(null);
      return;
    }
    const { error } = await supabase.from("videos").delete().eq("id", deleteId);
    if (!error) {
      await logActivity({
        action: `Deleted video #${deleteId}`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "video",
        entityId: deleteId,
      });
      setVideos(videos.filter(v => v.id !== deleteId));
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <AdminPageHeader
        section="MEDIA & ISSUES"
        title="The Binary & Video"
        subtitle="Manage video broadcasts, campus features, and embedded multimedia reports."
        badge={`${videos.length} Releases`}
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Plus size={15} /> Add Video
          </button>
        }
      />

      {/* LIST GRID */}
      {fetching ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 flex justify-center">
          <Loader2 className="animate-spin text-[#7A1324]" size={32} />
        </div>
      ) : videos.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 text-center">
          <Video className="mx-auto text-gray-300 mb-3" size={40} />
          <p className="font-serif italic text-gray-500">No videos uploaded yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {videos.map((v) => (
            <div key={v.id} className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden group hover:border-[#7A1324] transition flex flex-col">
              <div className="aspect-[4/3] w-full bg-[#141416] relative border-b border-[#E2E8F0] dark:border-neutral-800 overflow-hidden">
                {isYouTube(v.video_url) ? (
                  <iframe
                    src={getYouTubeEmbed(v.video_url)}
                    title={v.title}
                    className="w-full h-full"
                    allowFullScreen
                  />
                ) : (
                  <video src={v.video_url} controls className="w-full h-full object-contain" />
                )}
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition">
                  <button
                    type="button"
                    aria-label={`Preview ${v.title}`}
                    onClick={() => setPreviewVideoItem(v)}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center bg-white/95 border border-[#E2E8F0] rounded-lg p-1.5 text-slate-700 hover:bg-[#7A1324] hover:text-white transition"
                  >
                    <Eye size={14} />
                  </button>
                  <button 
                    aria-label={`Delete ${v.title}`}
                    onClick={() => setDeleteId(v.id)}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center bg-white/95 border border-[#E2E8F0] rounded-lg p-1.5 text-red-700 hover:bg-[#7A1324] hover:text-white transition"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] bg-[#F8FAFC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 px-2 py-0.5 rounded inline-block mb-1.5">
                    {v.video_type === 'link' ? 'Remote Link' : 'Internal File'}
                  </span>
                  <h3 className="font-serif font-bold text-slate-900 dark:text-white text-sm line-clamp-2 leading-snug">{v.title}</h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-neutral-400 line-clamp-2">{v.excerpt || "Multimedia broadcast"}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL — Two-Column Centered Glassmorphic Composer */}
      <ResponsiveModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Video Content"
        subtitle="THE BINARY BROADCAST"
        maxWidthClass="max-w-5xl"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (lg:col-span-5): Media Uploader & Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 rounded-xl overflow-hidden flex items-center justify-center">
              {preview ? (
                <video src={preview} controls className="w-full h-full object-contain p-2" />
              ) : isYouTube(form.video_url) ? (
                <iframe
                  src={getYouTubeEmbed(form.video_url)}
                  title={form.title || "Video preview"}
                  className="w-full h-full"
                  allowFullScreen
                />
              ) : (
                <div className="text-center p-6 space-y-2 text-neutral-400">
                  <Video className="mx-auto" size={28} />
                  <p className="font-mono text-[10px] uppercase tracking-wider">
                    Video Preview Frame (aspect-[4/3])
                  </p>
                </div>
              )}
            </div>

            <div className="relative border-2 border-dashed border-[#CBD5E1] dark:border-neutral-700 hover:border-[#7A1324] rounded-xl p-5 bg-white/60 dark:bg-neutral-900/50 text-center transition-colors">
              <input type="file" accept="video/*" onChange={handleFile} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
              <div className="text-xs text-neutral-600 dark:text-neutral-300 space-y-1">
                <Video className="mx-auto text-[#7A1324]" size={20} />
                <p className="font-mono font-bold uppercase tracking-wider">
                  {file ? file.name : "Upload Video File"}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] font-bold text-neutral-500 uppercase flex items-center gap-1">
                <LinkIcon size={12} /> External YouTube / Vimeo URL
              </label>
              <input
                placeholder="https://youtube.com/watch?v=..."
                value={form.video_url}
                onChange={(e) => {
                  setForm({ ...form, video_url: e.target.value });
                  setFile(null);
                  setPreview("");
                }}
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-[#7A1324]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] font-bold text-neutral-500 uppercase">
                Author / Producer
              </label>
              <input
                placeholder="Name"
                value={form.author_name}
                onChange={(e) => setForm({ ...form, author_name: e.target.value })}
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-[#7A1324]"
              />
            </div>
          </div>

          {/* Right Column (lg:col-span-7): Headline & Program Copy */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1">
              <label className="font-mono text-[10px] font-bold text-neutral-500 uppercase">
                Broadcast Title *
              </label>
              <input
                required
                placeholder="Enter video headline"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 rounded-lg font-serif text-xl font-bold focus:outline-none focus:border-[#7A1324]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] font-bold text-neutral-500 uppercase">
                Summary / Lead Excerpt
              </label>
              <textarea
                placeholder="Short broadcast summary..."
                value={form.excerpt}
                onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 rounded-lg text-sm h-24 focus:outline-none focus:border-[#7A1324]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] font-bold text-neutral-500 uppercase">
                Full Broadcast Notes / Transcript
              </label>
              <textarea
                placeholder="Detailed episode notes or coverage overview..."
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 rounded-lg text-sm h-40 focus:outline-none focus:border-[#7A1324]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setPreviewVideoItem(form)}
                className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-neutral-700 font-mono text-xs font-bold uppercase tracking-wider hover:border-[#7A1324] hover:text-[#7A1324] inline-flex items-center gap-1.5"
              >
                <Eye size={13} /> PREVIEW
              </button>
              <button
                type="submit"
                disabled={loading}
                className="bg-[#7A1324] text-white px-5 py-2.5 rounded-lg font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#5E0E1B] transition disabled:bg-gray-300"
              >
                {loading ? <Loader2 className="animate-spin" size={14} /> : "PUBLISH VIDEO"}
              </button>
            </div>
          </div>
        </form>
      </ResponsiveModal>

      {/* DELETE MODAL */}
      <ResponsiveModal
        isOpen={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        title="Delete Video?"
        subtitle="Confirm Removal"
        maxWidthClass="max-w-sm"
      >
        <div className="text-center">
          <p className="text-sm text-gray-500 mb-6">This action is permanent and will remove the video from the site.</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 rounded-lg border border-slate-200 font-bold text-xs text-gray-600 hover:bg-gray-50 transition">Cancel</button>
            <button onClick={confirmDelete} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white font-bold text-xs hover:bg-red-700 transition">Delete</button>
          </div>
        </div>
      </ResponsiveModal>

      <AdminPreviewModal
        isOpen={Boolean(previewVideoItem)}
        onClose={() => setPreviewVideoItem(null)}
        previewLabel="ISSUE PREVIEW"
        item={previewVideoItem}
        category="THE BINARY BROADCAST"
        isUnsaved={!previewVideoItem?.id}
        body={previewVideoItem?.content || previewVideoItem?.excerpt}
        videoEmbed={
          previewVideoItem?.video_url ? (
            isYouTube(previewVideoItem.video_url) ? (
              <iframe
                src={getYouTubeEmbed(previewVideoItem.video_url)}
                title={previewVideoItem.title}
                className="w-full h-full"
                allowFullScreen
              />
            ) : (
              <video
                src={previewVideoItem.video_url}
                controls
                className="w-full h-full object-contain"
              />
            )
          ) : null
        }
        metadata={
          previewVideoItem
            ? [
                {
                  label: "TYPE",
                  value:
                    previewVideoItem.video_type === "link"
                      ? "Remote Link"
                      : "Internal File",
                  highlight: true,
                },
                {
                  label: "PRODUCER / AUTHOR",
                  value: previewVideoItem.author_name || "The Binary Staff",
                },
                {
                  label: "PUBLISHED",
                  value: previewVideoItem.created_at
                    ? new Date(previewVideoItem.created_at).toLocaleDateString()
                    : "Draft",
                  fullWidth: true,
                },
              ]
            : []
        }
      />

    </div>
  );
}