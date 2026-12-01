import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import { Trash2, Plus, Video, Link as LinkIcon, X, Loader2 } from "lucide-react";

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
      <div className="bg-white border-2 border-[#20232A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A1424]">
            Content &amp; Media &bull; Multimedia Broadcasts
          </p>
          <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase">
            The Binar &amp; Video
          </h2>
          <p className="text-xs text-gray-600 mt-1">
            Manage video broadcasts, campus features, and embedded multimedia reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 bg-[#7A1424] text-white px-5 py-3 text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] transition shrink-0"
        >
          <Plus size={16} /> Add Video
        </button>
      </div>

      {/* LIST GRID */}
      {fetching ? (
        <div className="bg-white border-2 border-[#20232A] p-12 flex justify-center">
          <Loader2 className="animate-spin text-[#7A1424]" size={32} />
        </div>
      ) : videos.length === 0 ? (
        <div className="bg-white border-2 border-[#20232A] p-12 text-center">
          <Video className="mx-auto text-gray-300 mb-3" size={40} />
          <p className="font-serif italic text-gray-500">No videos uploaded yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.map((v) => (
            <div key={v.id} className="bg-white border-2 border-[#20232A] overflow-hidden group hover:border-[#7A1424] transition">
              <div className="aspect-video bg-[#20232A] relative border-b border-gray-200">
                {isYouTube(v.video_url) ? (
                  <iframe
                    src={getYouTubeEmbed(v.video_url)}
                    title={v.title}
                    className="w-full h-full"
                    allowFullScreen
                  />
                ) : (
                  <video src={v.video_url} controls className="w-full h-full object-cover" />
                )}
                <button 
                  aria-label={`Delete ${v.title}`}
                  onClick={() => setDeleteId(v.id)}
                  className="absolute top-2 right-2 min-w-[38px] min-h-[38px] flex items-center justify-center bg-white/95 border border-[#20232A] p-2 text-red-700 hover:bg-red-700 hover:text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 transition shadow"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="p-5 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424] bg-[#F5F3EF] border border-gray-300 px-2 py-0.5 inline-block">
                  {v.video_type === 'link' ? 'Remote Link' : 'Internal File'}
                </span>
                <h3 className="font-serif font-bold text-[#20232A] text-base line-clamp-1">{v.title}</h3>
                <p className="text-xs text-gray-600 line-clamp-2">{v.excerpt}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 bg-[#7A1424]/60 backdrop-blur-sm flex justify-center items-end sm:items-center z-50 p-0 sm:p-4">
          <div className="bg-white p-5 sm:p-8 rounded-t-2xl sm:rounded-none w-full max-w-lg animate-in zoom-in-95 duration-200 overflow-y-auto max-h-[92dvh]">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-black text-gray-900">Add Video Content</h2>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X /></button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-400 uppercase ml-1">Title</label>
                <input
                  required
                  placeholder="Enter video headline"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full border-gray-100 bg-gray-50 p-3 rounded-none focus:ring-2 focus:ring-black outline-none border transition"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-400 uppercase ml-1">Excerpt</label>
                <textarea
                  placeholder="Short description..."
                  value={form.excerpt}
                  onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                  className="w-full border-gray-100 bg-gray-50 p-3 rounded-none focus:ring-2 focus:ring-black outline-none border h-20 transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase ml-1">Author</label>
                    <input
                        placeholder="Name"
                        value={form.author_name}
                        onChange={(e) => setForm({ ...form, author_name: e.target.value })}
                        className="w-full border-gray-100 bg-gray-50 p-3 rounded-none focus:ring-2 focus:ring-black outline-none border transition"
                    />
                </div>
                <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase ml-1 flex items-center gap-1"><LinkIcon size={12}/> Link</label>
                    <input
                        placeholder="YouTube/Vimeo URL"
                        value={form.video_url}
                        onChange={(e) => {
                            setForm({ ...form, video_url: e.target.value });
                            setFile(null); // Clear file if URL is typed
                            setPreview("");
                        }}
                        className="w-full border-gray-100 bg-gray-50 p-3 rounded-none focus:ring-2 focus:ring-black outline-none border transition"
                    />
                </div>
              </div>

              <div className="relative border-2 border-dashed border-gray-100 rounded-none p-4 bg-gray-50 text-center">
                <input type="file" accept="video/*" onChange={handleFile} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <div className="text-sm text-gray-500">
                  <Video className="mx-auto mb-2 text-gray-400" />
                  {file ? <span className="text-[#7A1424] font-bold">{file.name}</span> : "Click to upload video file instead"}
                </div>
              </div>

              {preview && (
                <video src={preview} className="h-32 w-full rounded-none object-cover bg-[#7A1424]" />
              )}

              <button
                disabled={loading}
                className="w-full bg-[#7A1424] text-white py-4 rounded-none font-bold flex items-center justify-center gap-3 hover:bg-gray-800 transition disabled:bg-gray-300  shadow-red-100 mt-4"
              >
                {loading ? <Loader2 className="animate-spin" /> : "Publish Video"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {deleteId && (
        <div className="fixed inset-0 bg-[#7A1424]/60 flex justify-center items-center z-[60] p-4">
          <div className="bg-white p-8 rounded-none max-w-sm w-full text-center ">
            <h2 className="text-xl font-bold text-gray-900 mb-2">Delete Video?</h2>
            <p className="text-gray-500 mb-6">This action is permanent and will remove the video from the site.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 font-bold text-gray-400 hover:bg-gray-50 rounded-none transition">Cancel</button>
              <button onClick={confirmDelete} className="flex-1 py-3 bg-red-500 text-white font-bold rounded-none hover:bg-red-600 transition  shadow-blue-100">Delete</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}