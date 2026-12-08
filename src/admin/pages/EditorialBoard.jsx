import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { EDITORIAL_BOARD_POSITIONS, EDITORIAL_SECTIONS } from "../../utils/editorial";
import { hasPermission } from "../../utils/rbac";
import { checkTableExists, logActivity } from "../../utils/cmsService";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import ResponsiveModal from "../../components/ResponsiveModal";
import AdminPreviewModal from "../components/AdminPreviewModal";
import SmartImage from "../../components/SmartImage";
import {
  Award,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  ShieldAlert,
  Upload,
  UserCheck,
  UserX,
  Eye,
} from "lucide-react";

const EMPTY_MEMBER = {
  id: null,
  profile_id: "",
  full_name: "",
  position: "Staff Writers",
  department: "Editorial Staff",
  photo_url: "",
  bio: "",
  assigned_section: "",
  term_label: "AY 2026–2027",
  sort_order: 10,
  is_verified: true,
  is_active: true,
};

export default function EditorialBoard() {
  const { profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageBoard");

  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [articles, setArticles] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewMember, setPreviewMember] = useState(null);
  const [form, setForm] = useState(EMPTY_MEMBER);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const exists = await checkTableExists("editorial_board_members");
      setTableReady(exists);
      if (!exists) {
        setLoading(false);
        return;
      }

      const [memRes, profRes, artRes] = await Promise.all([
        supabase
          .from("editorial_board_members")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("full_name", { ascending: true }),
        supabase.from("profiles").select("id, full_name, avatar_url, bio, assigned_section").order("full_name"),
        supabase.from("articles").select("id, author_id, author_name, status"),
      ]);

      setMembers(memRes.data || []);
      setProfiles(profRes.data || []);
      setArticles(artRes.data || []);
    } catch (err) {
      console.error("Editorial board load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getContributionCount = (member) => {
    return articles.filter(
      (a) =>
        (a.status || "published") === "published" &&
        ((member.profile_id && a.author_id === member.profile_id) ||
          (a.author_name && a.author_name.toLowerCase() === member.full_name.toLowerCase()))
    ).length;
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateImageFile(file);
    if (!validation.valid) {
      showToast("error", validation.error);
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `board/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from("articles").upload(path, file);
      if (error) throw error;
      const { data } = supabase.storage.from("articles").getPublicUrl(path);
      setForm((prev) => ({ ...prev, photo_url: data.publicUrl }));
    } catch (err) {
      showToast("error", err.message || "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canManage || !form.full_name.trim()) return;
    setSaving(true);
    try {
      const posMeta = EDITORIAL_BOARD_POSITIONS.find((p) => p.title === form.position);
      const payload = {
        profile_id: form.profile_id || null,
        full_name: form.full_name.trim(),
        position: form.position,
        department: posMeta?.department || form.department || "Editorial Board",
        photo_url: form.photo_url.trim() || null,
        bio: form.bio.trim() || null,
        assigned_section: form.assigned_section || null,
        term_label: form.term_label.trim() || "AY 2026–2027",
        sort_order: posMeta?.order || Number(form.sort_order) || 50,
        is_verified: Boolean(form.is_verified),
        is_active: Boolean(form.is_active),
        updated_at: new Date().toISOString(),
      };

      if (form.id) {
        const { data, error } = await supabase
          .from("editorial_board_members")
          .update(payload)
          .eq("id", form.id)
          .select();
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error("Database RLS blocked updating this board member.");
        }
        setMembers((prev) =>
          prev.map((m) => (m.id === form.id ? { ...m, ...data[0] } : m))
        );
        await logActivity({
          action: "Updated Editorial Board Member",
          userId: profile?.id,
          userName: profile?.full_name,
          userRole: role,
          entityType: "editorial_board",
          entityId: form.id,
          details: `${payload.full_name} — ${payload.position}`,
        });
        showToast("success", "Editorial board member updated.");
      } else {
        const { data, error } = await supabase
          .from("editorial_board_members")
          .insert([payload])
          .select();
        if (error) throw error;
        if (data?.[0]) {
          setMembers((prev) => [...prev, data[0]]);
        }
        await logActivity({
          action: "Added Editorial Board Member",
          userId: profile?.id,
          userName: profile?.full_name,
          userRole: role,
          entityType: "editorial_board",
          details: `${payload.full_name} — ${payload.position}`,
        });
        showToast("success", "Editorial board member added.");
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast("error", err.message || "Failed to save board member.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!canManage || !window.confirm("Remove this member from the Editorial Board directory?")) return;
    const { error } = await supabase.from("editorial_board_members").delete().eq("id", id);
    if (error) showToast("error", error.message);
    else {
      showToast("success", "Member removed.");
      loadData();
    }
  };

  if (!tableReady) {
    return (
      <div className="bg-white border-2 border-[#7A1324] p-8 max-w-2xl">
        <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase mb-3">
          Editorial Board Module Setup Required
        </h2>
        <p className="text-sm text-gray-700 leading-relaxed">
          Run{" "}
          <code className="bg-[#F5F3EF] px-2 py-0.5 text-[#7A1324] font-mono text-xs">
            client/supabase/migrations/003_comprehensive_newsroom_upgrade.sql
          </code>{" "}
          in Supabase SQL Editor to enable verified Editorial Board management.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`p-3.5 border-2 text-xs font-bold uppercase tracking-wider flex items-center justify-between ${
            toast.type === "error"
              ? "bg-red-50 border-[#A52A36] text-[#7A1324]"
              : "bg-emerald-50 border-emerald-700 text-emerald-900"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            System &bull; Masthead &amp; Contributors
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Editorial Board Directory
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Only verified and active appointments appear on the public Editorial Board page. Positions are never auto-assigned.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_MEMBER);
              setModalOpen(true);
            }}
            className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
          >
            <Plus size={16} /> + Add Verified Member
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center text-sm font-serif italic text-gray-500">
          Loading editorial board...
        </div>
      ) : members.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center space-y-2">
          <Award size={32} className="mx-auto text-gray-300" />
          <p className="font-serif font-bold text-[#20232A]">No verified editorial board appointments added yet.</p>
          <p className="text-xs text-gray-500">
            Add verified staff members manually once their appointments are confirmed by the Publication Adviser.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {members.map((m) => (
            <div key={m.id} className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-4">
                {m.photo_url ? (
                  <SmartImage
                    src={m.photo_url}
                    alt={m.full_name}
                    mode="avatar"
                    fit="cover"
                    containerClassName="w-16 h-16 border-2 border-[#20232A] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 bg-[#7A1324] text-white flex items-center justify-center font-serif font-black text-xl shrink-0">
                    {m.full_name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap gap-1.5 mb-1">
                    {m.is_verified ? (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300">
                        <CheckCircle2 size={10} /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300">
                        <ShieldAlert size={10} /> Unverified (Hidden)
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 border ${
                        m.is_active
                          ? "bg-blue-50 text-[#7A1324] border-blue-200"
                          : "bg-gray-100 text-gray-500 border-gray-300"
                      }`}
                    >
                      {m.is_active ? <UserCheck size={10} /> : <UserX size={10} />}
                      {m.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <h3 className="font-serif font-black text-lg text-[#20232A] truncate">{m.full_name}</h3>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#7A1324]">{m.position}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {m.assigned_section ? `Section: ${m.assigned_section} • ` : ""}
                    {m.term_label}
                  </p>
                </div>
              </div>

              {m.bio && <p className="text-xs text-gray-600 leading-relaxed line-clamp-3">{m.bio}</p>}

              <div className="pt-3 border-t border-gray-200 flex items-center justify-between text-xs">
                <span className="font-bold text-[#20232A]">
                  {getContributionCount(m)} published {getContributionCount(m) === 1 ? "article" : "articles"}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewMember(m)}
                    title="Preview Member Profile"
                    className="p-1.5 border border-gray-300 hover:border-[#7A1324] text-slate-600 hover:text-[#7A1324]"
                  >
                    <Eye size={14} />
                  </button>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...EMPTY_MEMBER, ...m, profile_id: m.profile_id || "" });
                          setModalOpen(true);
                        }}
                        className="p-1.5 border border-gray-300 hover:border-[#7A1324]"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="p-1.5 border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle="EDITORIAL BOARD • MASTHEAD"
        maxWidthClass="max-w-5xl"
        title={form.id ? "Edit Editorial Board Member" : "Add Verified Editorial Board Member"}
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (lg:col-span-5): Portrait Preview & Classification */}
          <div className="lg:col-span-5 space-y-4">
            <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 rounded-xl overflow-hidden flex items-center justify-center">
              {form.photo_url ? (
                <img
                  src={form.photo_url}
                  alt={form.full_name || "Member portrait"}
                  className="w-full h-full object-contain p-2"
                />
              ) : (
                <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  No Portrait Uploaded
                </span>
              )}
            </div>

            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                Profile Photograph
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={form.photo_url}
                  onChange={(e) => setForm({ ...form, photo_url: e.target.value })}
                  placeholder="https://..."
                  className="flex-1 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3 py-2 text-xs bg-white dark:bg-neutral-900"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#20232A] font-mono text-[10px] font-bold uppercase cursor-pointer hover:bg-[#F5F3EF]">
                  <Upload size={13} /> {uploading ? "..." : "Upload"}
                  <input type="file" accept={ACCEPTED_IMAGE_INPUT} onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Assigned Section
                </label>
                <select
                  value={form.assigned_section}
                  onChange={(e) => setForm({ ...form, assigned_section: e.target.value })}
                  className="w-full border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3 py-2 text-xs bg-white dark:bg-neutral-900"
                >
                  <option value="">All / General</option>
                  {EDITORIAL_SECTIONS.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Academic Term
                </label>
                <input
                  type="text"
                  value={form.term_label}
                  onChange={(e) => setForm({ ...form, term_label: e.target.value })}
                  className="w-full border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3 py-2 text-xs bg-white dark:bg-neutral-900"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 text-xs font-bold cursor-pointer">
                <span>Verified Official Appointment</span>
                <input
                  type="checkbox"
                  checked={form.is_verified}
                  onChange={(e) => setForm({ ...form, is_verified: e.target.checked })}
                  className="accent-[#7A1324]"
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800 text-xs font-bold cursor-pointer">
                <span>Active Member</span>
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="accent-[#7A1324]"
                />
              </label>
            </div>
          </div>

          {/* Right Column (lg:col-span-7): Identity & Biography */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                Link Existing Newsroom Account (Optional)
              </label>
              <select
                value={form.profile_id}
                onChange={(e) => {
                  const prof = profiles.find((p) => p.id === e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    profile_id: e.target.value,
                    full_name: prof?.full_name || prev.full_name,
                    photo_url: prof?.avatar_url || prev.photo_url,
                    bio: prof?.bio || prev.bio,
                    assigned_section: prof?.assigned_section || prev.assigned_section,
                  }));
                }}
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3 py-2 text-xs bg-white dark:bg-neutral-900"
              >
                <option value="">-- Manual Entry / External Contributor --</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3 py-2 text-sm font-serif font-bold bg-white dark:bg-neutral-900"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Official Position *
                </label>
                <select
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                  className="w-full border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-neutral-900"
                >
                  {EDITORIAL_BOARD_POSITIONS.map((p) => (
                    <option key={p.title} value={p.title}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                Editorial Biography &amp; Beat Background
              </label>
              <textarea
                rows={8}
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                placeholder="Academic program, editorial beat, and journalism background..."
                className="w-full border border-[#E2E8F0] dark:border-neutral-700 rounded-lg px-3.5 py-2.5 text-sm leading-relaxed bg-white dark:bg-neutral-900"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#E2E8F0] dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setPreviewMember(form)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-neutral-700 font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:border-[#7A1324] hover:text-[#7A1324]"
              >
                <Eye size={13} /> Preview
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-neutral-700 font-mono text-xs font-bold uppercase"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#7A1324] text-white font-mono text-xs font-bold uppercase tracking-widest hover:bg-[#5E0E1B]"
              >
                {saving ? "Saving..." : "Save Member"}
              </button>
            </div>
          </div>
        </form>
      </ResponsiveModal>

      <AdminPreviewModal
        isOpen={Boolean(previewMember)}
        onClose={() => setPreviewMember(null)}
        previewLabel="MEMBER PREVIEW"
        item={previewMember}
        title={previewMember?.full_name || "Editorial Board Member"}
        subtitle={previewMember?.position}
        category="EDITORIAL BOARD • MASTHEAD"
        body={previewMember?.bio || "No editorial biography recorded yet."}
        isUnsaved={!previewMember?.id}
        onEdit={
          canManage && previewMember?.id && !modalOpen
            ? () => {
                const target = previewMember;
                setPreviewMember(null);
                setForm({ ...EMPTY_MEMBER, ...target, profile_id: target.profile_id || "" });
                setModalOpen(true);
              }
            : undefined
        }
        metadata={
          previewMember
            ? [
                {
                  label: "POSITION",
                  value: previewMember.position || "Staff",
                  highlight: true,
                },
                {
                  label: "DEPARTMENT",
                  value: previewMember.department || "Editorial Staff",
                },
                {
                  label: "SECTION",
                  value: previewMember.assigned_section || "General",
                },
                {
                  label: "TERM",
                  value: previewMember.term_label || "AY 2026–2027",
                },
              ]
            : []
        }
      />
    </div>
  );
}
