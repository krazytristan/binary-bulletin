import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import SmartImage from "../../components/SmartImage";
import ResponsiveModal from "../../components/ResponsiveModal";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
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
  Eye
} from "lucide-react";

export default function Events() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "deleteArticles");

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [previewEvent, setPreviewEvent] = useState(null);

  const [form, setForm] = useState({
    title: "",
    event_date: "",
    event_time: "",
    location: "",
    description: "",
    image_url: "",
    category: "Campus Event",
    status: "Upcoming",
    organizer: "The Binary Bulletin",
  });

  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    fetchEvents();
  }, []);

  // 📡 FETCH DATA
  const fetchEvents = async () => {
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
    } finally {
      setLoading(false);
    }
  };

  // 🖼️ HANDLE IMAGE (VALIDATION + PREVIEW)
  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    setImageError("");
    if (!file) return;

    const check = await validateImageFile(file);
    if (!check.valid) {
      setImageError(check.error);
      return;
    }

    if (preview && preview.startsWith('blob:')) URL.revokeObjectURL(preview);
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const uploadImage = async () => {
    if (!imageFile) return form.image_url;

    const fileExt = imageFile.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `event-thumbnails/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("events")
      .upload(filePath, imageFile, {
        contentType: imageFile.type,
        cacheControl: "3600",
      });

    if (uploadError) {
      console.error("Storage Upload Error:", uploadError.message);
      return null;
    }

    const { data } = supabase.storage.from("events").getPublicUrl(filePath);
    return data.publicUrl;
  };

  // ✍️ SAVE LOGIC
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const publicUrl = await uploadImage();
      
      if (imageFile && !publicUrl) {
        throw new Error("Image upload failed. Check Supabase Storage permissions.");
      }

      const payload = {
        title: form.title,
        event_date: form.event_date,
        event_time: form.event_time,
        location: form.location,
        description: form.description,
        image_url: publicUrl,
      };

      let error;
      if (editing) {
        const { error: err } = await supabase
          .from("events")
          .update(payload)
          .eq("id", editing.id);
        error = err;
      } else {
        const { error: err } = await supabase
          .from("events")
          .insert([payload]);
        error = err;
      }

      if (error) throw error;

      await logActivity({
        action: `${editing ? "Updated" : "Created"} event "${form.title}"`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "event",
      });

      setModalOpen(false);
      resetForm();
      await fetchEvents(); // Refresh list from DB
    } catch (err) {
      console.error("Database Error:", err.message);
      alert(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // 🗑️ FIXED DELETE LOGIC
  const confirmDelete = async () => {
    if (!canDelete) {
      alert("Your role does not permit deleting events.");
      setDeleteId(null);
      return;
    }
    try {
      // 1. Delete from database first
      const { error } = await supabase
        .from("events")
        .delete()
        .eq("id", deleteId);

      if (error) throw error;

      await logActivity({
        action: `Deleted event #${deleteId}`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "event",
        entityId: deleteId,
      });

      // 2. Only update local state if DB deletion succeeded
      setEvents(prev => prev.filter(e => e.id !== deleteId));
      setDeleteId(null);
      
    } catch (err) {
      console.error("Delete failed:", err.message);
      alert("Failed to delete from server. Check your RLS policies.");
    }
  };

  const resetForm = () => {
    setForm({
      title: "",
      event_date: "",
      event_time: "",
      location: "",
      description: "",
      image_url: "",
      category: "Campus Event",
      status: "Upcoming",
      organizer: "The Binary Bulletin",
    });
    setEditing(null);
    setImageFile(null);
    if (preview && preview.startsWith('blob:')) URL.revokeObjectURL(preview);
    setPreview("");
  };

  const openEdit = (event) => {
    setEditing(event);
    setForm({
      title: event.title,
      event_date: event.event_date,
      event_time: event.event_time,
      location: event.location,
      description: event.description,
      image_url: event.image_url,
    });
    setPreview(event.image_url);
    setModalOpen(true);
  };

  const filteredEvents = events.filter(e => 
    e.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.location?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* HEADER SECTION */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Newsroom Desk &bull; Campus Schedule
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Campus Events
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Manage and publish verified campus engagements, schedules, and venues.
          </p>
        </div>
        <button 
          type="button"
          onClick={() => { resetForm(); setModalOpen(true); }}
          className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <Plus size={16} /> + New Event
        </button>
      </div>

      {/* SEARCH BAR */}
      <div className="relative group max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7A1324] transition-colors" size={16} />
        <input 
          type="text"
          placeholder="Search events or venues..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-gray-300 text-sm outline-none focus:border-[#7A1324] transition"
        />
      </div>

      {/* TABLE/LIST (Mobile Cards + Desktop Table) */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-20 flex justify-center"><Loader2 className="animate-spin text-[#7A1324]" size={32} /></div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-20 text-center text-gray-400">No events scheduled.</div>
        ) : (
          <>
            {/* Mobile Cards (<md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {filteredEvents.map((event) => (
                <div key={`m-${event.id}`} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <SmartImage
                      src={event.image_url}
                      alt={event.title}
                      mode="thumbnail"
                      fit="cover"
                      containerClassName="w-16 h-16 shrink-0 border border-gray-100"
                      fallbackLabel=""
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm text-gray-900 line-clamp-2">{event.title}</p>
                      <p className="text-xs font-semibold text-[#7A1324] mt-1">
                        {new Date(event.event_date).toLocaleDateString()} &bull; {event.event_time}
                      </p>
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin size={12} className="shrink-0 text-gray-400" />
                        <span className="truncate">{event.location}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => openEdit(event)}
                      className="min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-bold bg-[#7A1324] text-white"
                    >
                      <Edit3 size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteId(event.id)}
                      className="min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-bold border border-red-200 bg-red-50 text-red-600"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>=md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 text-xs uppercase tracking-widest text-gray-400 font-bold">
                  <th className="px-6 py-4">Event</th>
                  <th className="px-6 py-4">Schedule</th>
                  <th className="px-6 py-4">Venue</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredEvents.map((event) => (
                  <tr key={event.id} className="hover:bg-gray-50/50 transition">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <SmartImage
                          src={event.image_url}
                          alt={event.title}
                          mode="thumbnail"
                          fit="contain"
                          containerClassName="w-14 h-14 shrink-0 border border-[#E5E2DC] bg-[#F3F1EC]"
                          fallbackLabel=""
                        />
                        <span className="font-bold text-gray-900 line-clamp-1">{event.title}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-700">
                          {new Date(event.event_date).toLocaleDateString()}
                        </span>
                        <span className="text-xs text-gray-400 flex items-center gap-1 uppercase font-black tracking-tighter">
                          <Clock size={12} className="text-blue-400" /> {event.event_time}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1 text-xs font-bold text-gray-600">
                        <MapPin size={14} className="text-gray-300" />
                        {event.location}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewEvent(event)}
                          title="Preview Event Brief"
                          className="p-2 text-gray-400 hover:text-[#7A1324] hover:bg-slate-100 rounded-none transition"
                        >
                          <Eye size={18} />
                        </button>
                        <button onClick={() => openEdit(event)} className="p-2 text-gray-400 hover:text-[#7A1324] hover:bg-blue-50 rounded-none transition">
                          <Edit3 size={18} />
                        </button>
                        <button onClick={() => setDeleteId(event.id)} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-none transition">
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* MODAL */}
      <ResponsiveModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Event" : "New Event"}
        subtitle="Campus Calendar"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Title</label>
                <input required value={form.title} onChange={e => setForm({...form, title: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Date</label>
                  <input type="date" required value={form.event_date} onChange={e => setForm({...form, event_date: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Time</label>
                  <input type="text" placeholder="10:00 AM" required value={form.event_time} onChange={e => setForm({...form, event_time: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Venue / Campus Location</label>
                <input required value={form.location} onChange={e => setForm({...form, location: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Category</label>
                  <select value={form.category} onChange={e => setForm({...form, category: e.target.value})} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold outline-none">
                    <option value="Campus Event">Campus Event</option>
                    <option value="Academic">Academic</option>
                    <option value="Student Org">Student Org</option>
                    <option value="Sports">Sports</option>
                    <option value="Cultural">Cultural</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Status</label>
                  <select value={form.status} onChange={e => setForm({...form, status: e.target.value})} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold outline-none">
                    <option value="Upcoming">Upcoming</option>
                    <option value="Ongoing">Ongoing</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Organizing Body</label>
                  <input value={form.organizer} onChange={e => setForm({...form, organizer: e.target.value})} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs outline-none" />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Poster / Graphic (Auto-Fit)</label>
              <div className="relative min-h-[220px] bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 flex flex-col items-center justify-center overflow-hidden group p-2">
                {preview ? (
                  <>
                    <img
                      src={preview}
                      alt="Event banner preview"
                      className="w-full h-auto max-h-64 object-contain"
                    />
                    <div className="absolute top-2 right-2 z-20">
                      <button type="button" onClick={() => { setImageFile(null); setPreview(""); }} className="bg-white/95 p-1.5 rounded-full text-red-500 shadow hover:bg-red-50 transition"><X size={16}/></button>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-6">
                    <ImageIcon className="mx-auto text-gray-400 mb-2" size={32} />
                    <p className="text-xs text-gray-500 font-bold">Click to upload poster (JPG, PNG, WebP)</p>
                  </div>
                )}
                <input type="file" accept={ACCEPTED_IMAGE_INPUT} onChange={handleImageChange} className="absolute inset-0 z-10 opacity-0 cursor-pointer" />
              </div>
              {imageError && <p className="text-xs text-red-600 font-medium">{imageError}</p>}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Description</label>
            <textarea rows="4" value={form.description} onChange={e => setForm({...form, description: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#7A1324]/20 outline-none" placeholder="Provide event details..." />
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setPreviewEvent({ ...form, image_url: preview || form.image_url })}
              className="sm:w-auto px-5 py-3.5 border border-[#E2E8F0] bg-white text-[#1A1A1A] rounded-lg font-mono text-xs font-bold uppercase tracking-wider hover:border-[#7A1324] hover:text-[#7A1324] transition inline-flex items-center justify-center gap-2"
            >
              <Eye size={15} /> Preview Event Brief
            </button>
            <button 
              disabled={saving}
              className="flex-1 bg-[#7A1324] text-white py-3.5 rounded-lg font-bold hover:bg-[#5E0E1B] transition flex items-center justify-center gap-2 disabled:bg-gray-300"
            >
              {saving ? <Loader2 className="animate-spin" size={20} /> : (editing ? "Update Event" : "Publish Event")}
            </button>
          </div>
        </form>
      </ResponsiveModal>

      {/* DELETE DIALOG */}
      <ResponsiveModal
        isOpen={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        title="Cancel Event?"
        subtitle="Confirm Removal"
        maxWidthClass="max-w-sm"
      >
        <div className="text-center">
          <p className="text-sm text-gray-500 mb-6">This will permanently remove the event from The Binary Bulletin events calendar.</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-gray-600 hover:bg-gray-50">Back</button>
            <button onClick={confirmDelete} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700">Delete</button>
          </div>
        </div>
      </ResponsiveModal>

      {/* PREVIEW EVENT BRIEF MODAL */}
      <ResponsiveModal
        isOpen={Boolean(previewEvent)}
        onClose={() => setPreviewEvent(null)}
        title="Event Brief Public Preview"
        subtitle="Two-Column Editorial Layout"
        maxWidthClass="max-w-5xl"
        zIndexClass="z-[70]"
        bodyClassName="bg-[#FAF9F6] text-[#1A1A1A] p-6 sm:p-8"
      >
        {previewEvent && (
          <div className="border-t-4 border-t-[#7A1324] pt-5 space-y-6">
            <div className="border-b border-[#E5E2DC] pb-5">
              <div className="flex flex-wrap items-center gap-2 mb-3 font-mono text-[10px] font-bold uppercase tracking-wider">
                <span className="bg-[#7A1324] text-white px-2.5 py-0.5">
                  {previewEvent.category || "Campus Event"}
                </span>
                <span className="px-2.5 py-0.5 border border-[#E5E2DC] bg-white text-[#1A1A1A]">
                  {previewEvent.status || "Upcoming"}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-black tracking-tight text-[#1A1A1A]">
                {previewEvent.title || "Untitled Event"}
              </h2>
              <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-[11px] uppercase tracking-wider">
                <div className="p-2.5 bg-white border border-[#E5E2DC]">
                  <span className="block text-[10px] text-[#76726B]">Date</span>
                  <span className="font-bold">{previewEvent.event_date || "TBA"}</span>
                </div>
                <div className="p-2.5 bg-white border border-[#E5E2DC]">
                  <span className="block text-[10px] text-[#76726B]">Time</span>
                  <span className="font-bold">{previewEvent.event_time || "Time TBA"}</span>
                </div>
                <div className="p-2.5 bg-white border border-[#E5E2DC]">
                  <span className="block text-[10px] text-[#76726B]">Venue</span>
                  <span className="font-bold">{previewEvent.location || "Campus TBA"}</span>
                </div>
                <div className="p-2.5 bg-white border border-[#E5E2DC]">
                  <span className="block text-[10px] text-[#76726B]">Organizing Body</span>
                  <span className="font-bold">{previewEvent.organizer || "The Binary Bulletin"}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              {previewEvent.image_url && (
                <div className="md:col-span-5 bg-[#F3F1EC] border border-[#E5E2DC] flex items-center justify-center overflow-hidden p-2">
                  <img
                    src={previewEvent.image_url}
                    alt={previewEvent.title}
                    className="w-full h-auto max-h-[55vh] object-contain"
                  />
                </div>
              )}
              <div className={previewEvent.image_url ? "md:col-span-7 md:border-l md:border-[#E5E2DC] md:pl-8" : "md:col-span-12"}>
                <p className="font-sans text-base leading-[1.75] text-[#2A2A2A] whitespace-pre-line first-letter:float-left first-letter:text-5xl first-letter:font-serif first-letter:font-black first-letter:leading-[0.82] first-letter:mr-3 first-letter:mt-1 first-letter:text-[#7A1324]">
                  {previewEvent.description || "No event description provided yet."}
                </p>
              </div>
            </div>
          </div>
        )}
      </ResponsiveModal>

    </div>
  );
}