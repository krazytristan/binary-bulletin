import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import SmartImage from "../../components/SmartImage";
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
  X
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

  const [form, setForm] = useState({
    title: "",
    event_date: "",
    event_time: "",
    location: "",
    description: "",
    image_url: "",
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
    setForm({ title: "", event_date: "", event_time: "", location: "", description: "", image_url: "" });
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
      <div className="bg-white border-2 border-[#20232A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A1424]">
            Newsroom Desk &bull; Campus Schedule
          </p>
          <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase">
            Campus Events
          </h2>
          <p className="text-xs text-gray-600 mt-1">
            Manage and publish verified campus engagements, schedules, and venues.
          </p>
        </div>
        <button 
          type="button"
          onClick={() => { resetForm(); setModalOpen(true); }}
          className="inline-flex items-center justify-center gap-2 bg-[#7A1424] text-white px-5 py-3 text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] transition shrink-0"
        >
          <Plus size={16} /> New Event
        </button>
      </div>

      {/* SEARCH BAR */}
      <div className="relative group max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7A1424] transition-colors" size={16} />
        <input 
          type="text"
          placeholder="Search events or venues..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-gray-300 text-sm outline-none focus:border-[#7A1424] transition"
        />
      </div>

      {/* TABLE/LIST (Mobile Cards + Desktop Table) */}
      <div className="bg-white border-2 border-[#20232A] overflow-hidden">
        {loading ? (
          <div className="p-20 flex justify-center"><Loader2 className="animate-spin text-[#7A1424]" size={32} /></div>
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
                      <p className="text-xs font-semibold text-[#7A1424] mt-1">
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
                      className="min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-bold bg-[#7A1424] text-white"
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
                          fit="cover"
                          containerClassName="w-12 h-12 shrink-0 border border-gray-100"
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
                        <button onClick={() => openEdit(event)} className="p-2 text-gray-400 hover:text-[#7A1424] hover:bg-blue-50 rounded-none transition">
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
      {modalOpen && (
        <div className="fixed inset-0 bg-[#7A1424]/60 backdrop-blur-sm flex justify-center items-end sm:items-center z-50 p-0 sm:p-4">
          <div className="bg-white p-5 sm:p-6 md:p-8 rounded-t-2xl sm:rounded-none w-full max-w-3xl overflow-y-auto max-h-[94dvh] animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-black text-gray-900">{editing ? 'Edit' : 'New'} Event</h2>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X /></button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Title</label>
                    <input required value={form.title} onChange={e => setForm({...form, title: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-100 rounded-none focus:ring-2 focus:ring-black outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Date</label>
                      <input type="date" required value={form.event_date} onChange={e => setForm({...form, event_date: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-100 rounded-none focus:ring-2 focus:ring-black outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Time</label>
                      <input type="text" placeholder="10:00 AM" required value={form.event_time} onChange={e => setForm({...form, event_time: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-100 rounded-none focus:ring-2 focus:ring-black outline-none text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Location</label>
                    <input required value={form.location} onChange={e => setForm({...form, location: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-100 rounded-none focus:ring-2 focus:ring-black outline-none" />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Thumbnail</label>
                  <div className="relative aspect-video bg-gray-50 rounded-none border-2 border-dashed border-gray-200 flex flex-col items-center justify-center overflow-hidden group">
                    {preview ? (
                      <>
                        <SmartImage
                          src={preview}
                          alt="Event banner preview"
                          mode="preview"
                          fit="contain"
                          showDimensionsBadge
                          containerClassName="w-full h-full"
                        />
                        <div className="absolute top-2 right-2 z-20">
                          <button type="button" onClick={() => { setImageFile(null); setPreview(""); }} className="bg-white/95 p-1.5 rounded-full text-red-500 shadow hover:bg-red-50 transition"><X size={16}/></button>
                        </div>
                      </>
                    ) : (
                      <div className="text-center p-6">
                        <ImageIcon className="mx-auto text-gray-300 mb-2" size={32} />
                        <p className="text-xs text-gray-400 font-bold">Click to upload banner (JPG, PNG, WebP)</p>
                      </div>
                    )}
                    <input type="file" accept={ACCEPTED_IMAGE_INPUT} onChange={handleImageChange} className="absolute inset-0 z-10 opacity-0 cursor-pointer" />
                  </div>
                  {imageError && <p className="text-xs text-red-600 font-medium">{imageError}</p>}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Description</label>
                <textarea rows="4" value={form.description} onChange={e => setForm({...form, description: e.target.value})} className="w-full p-3 bg-gray-50 border border-gray-100 rounded-none focus:ring-2 focus:ring-black outline-none" placeholder="Provide event details..." />
              </div>

              <button 
                disabled={saving}
                className="w-full bg-[#7A1424] text-white py-4 rounded-none font-bold hover:bg-gray-800 transition flex items-center justify-center gap-2 disabled:bg-gray-300  shadow-red-100"
              >
                {saving ? <Loader2 className="animate-spin" size={20} /> : 'Publish Event'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* DELETE DIALOG */}
      {deleteId && (
        <div className="fixed inset-0 bg-[#7A1424]/60 flex justify-center items-center z-[60] p-4">
          <div className="bg-white p-8 rounded-none max-w-sm w-full text-center ">
            <h2 className="text-xl font-bold text-gray-900 mb-2">Cancel Event?</h2>
            <p className="text-gray-500 mb-6">This will permanently remove the event from The Binary Bulletin events calendar.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-3 font-bold text-gray-400 hover:bg-gray-50 rounded-none">Back</button>
              <button onClick={confirmDelete} className="flex-1 py-3 bg-red-500 text-white font-bold rounded-none hover:bg-red-600  shadow-blue-100">Delete</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}