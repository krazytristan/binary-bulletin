import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { formatDate } from "../../utils/editorial";
import { hasPermission } from "../../utils/rbac";
import { checkTableExists, logActivity } from "../../utils/cmsService";
import ResponsiveModal from "../../components/ResponsiveModal";
import { AlertOctagon, Plus, CheckCircle2, XCircle, Trash2 } from "lucide-react";

const EMPTY_CORRECTION = {
  id: null,
  article_id: "",
  article_title: "",
  correction_type: "clarification",
  summary: "",
  details: "",
  status: "published",
};

export default function Corrections() {
  const { profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageCorrections");

  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [corrections, setCorrections] = useState([]);
  const [articles, setArticles] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_CORRECTION);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const exists = await checkTableExists("corrections");
      setTableReady(exists);
      if (!exists) {
        setLoading(false);
        return;
      }
      const [corrRes, artRes] = await Promise.all([
        supabase.from("corrections").select("*").order("created_at", { ascending: false }),
        supabase.from("articles").select("id, title").order("created_at", { ascending: false }).limit(100),
      ]);
      setCorrections(corrRes.data || []);
      setArticles(artRes.data || []);
    } catch (err) {
      console.error("Corrections load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      const selectedArt = articles.find((a) => a.id === form.article_id);
      const payload = {
        article_id: form.article_id || null,
        article_title: selectedArt?.title || form.article_title.trim(),
        correction_type: form.correction_type,
        summary: form.summary.trim(),
        details: form.details.trim(),
        status: form.status,
        published_by: profile?.id || null,
        published_by_name: profile?.full_name || "Editorial Board",
        published_at: form.status === "published" ? new Date().toISOString() : null,
      };
      if (form.id) {
        const { error } = await supabase.from("corrections").update(payload).eq("id", form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("corrections").insert([payload]);
        if (error) throw error;
      }
      await logActivity({
        action: "Published Correction",
        userId: profile?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "correction",
        details: payload.article_title,
      });
      setModalOpen(false);
      showToast("success", "Correction record saved.");
      loadData();
    } catch (err) {
      showToast("error", err.message || "Failed to save correction.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id, status) => {
    if (!canManage) return;
    const { error } = await supabase
      .from("corrections")
      .update({
        status,
        published_by: profile?.id || null,
        published_by_name: profile?.full_name || "Editorial Board",
        published_at: status === "published" ? new Date().toISOString() : null,
      })
      .eq("id", id);
    if (!error) {
      showToast("success", `Correction marked ${status}.`);
      loadData();
    }
  };

  const handleDelete = async (id) => {
    if (!canManage || !window.confirm("Delete this correction record?")) return;
    const { error } = await supabase.from("corrections").delete().eq("id", id);
    if (!error) loadData();
  };

  if (!tableReady) {
    return (
      <div className="bg-white border-2 border-[#7A1324] p-8 max-w-2xl">
        <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase mb-3">
          Corrections Desk Setup Required
        </h2>
        <p className="text-sm text-gray-700">
          Run <code className="font-mono">003_comprehensive_newsroom_upgrade.sql</code> in Supabase SQL Editor.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`p-3.5 border-2 text-xs font-bold uppercase tracking-wider ${
            toast.type === "error"
              ? "bg-red-50 border-[#A52A36] text-[#7A1324]"
              : "bg-emerald-50 border-emerald-700 text-emerald-900"
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Engagement &amp; Standards &bull; Accountability
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Corrections &amp; Clarifications Desk
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Review reader-submitted error reports and publish transparent corrections on the public Corrections page and linked articles.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_CORRECTION);
              setModalOpen(true);
            }}
            className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
          >
            <Plus size={16} /> + Issue Correction
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center text-sm font-serif italic text-gray-500">
          Loading corrections...
        </div>
      ) : corrections.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center">
          <AlertOctagon size={32} className="mx-auto text-gray-300 mb-3" />
          <p className="font-serif font-bold text-[#20232A]">No correction notices logged.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          {/* Mobile Cards (<md) */}
          <div className="md:hidden divide-y divide-gray-200">
            {corrections.map((c) => (
              <div key={`m-${c.id}`} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-[#7A1324] text-white rounded">
                    {c.correction_type.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 border rounded ${
                      c.status === "published"
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                        : c.status === "pending"
                        ? "bg-amber-100 text-amber-900 border-amber-300"
                        : "bg-gray-100 text-gray-600 border-gray-300"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <h3 className="font-serif font-bold text-base text-[#20232A]">{c.article_title}</h3>
                <p className="text-xs font-semibold text-[#7A1324]">{c.summary}</p>
                <p className="text-xs text-gray-600">{c.details}</p>
                {canManage && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {c.status !== "published" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(c.id, "published")}
                        className="px-3 py-1 bg-emerald-700 text-white text-[10px] font-bold uppercase rounded"
                      >
                        Publish
                      </button>
                    )}
                    {c.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(c.id, "dismissed")}
                        className="px-3 py-1 border border-gray-300 text-gray-700 text-[10px] font-bold uppercase rounded"
                      >
                        Dismiss
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="px-2.5 py-1 border border-red-200 text-red-700 text-[10px] font-bold uppercase rounded"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Full-Width Desktop Table (>=md) */}
          <div className="hidden md:block w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-5">Article / Notice</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Summary &amp; Details</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Logged</th>
                  {canManage && <th className="py-3 px-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70">
                {corrections.map((c) => (
                  <tr key={c.id} className="hover:bg-white/60 transition">
                    <td className="py-3.5 px-5 font-serif font-bold text-sm text-[#20232A] max-w-[220px]">
                      {c.article_title}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-[#7A1324] text-white rounded">
                        {c.correction_type.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <p className="font-semibold text-[#7A1324]">{c.summary}</p>
                      <p className="text-[11px] text-gray-600 line-clamp-2 mt-0.5">{c.details}</p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 border rounded ${
                          c.status === "published"
                            ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                            : c.status === "pending"
                            ? "bg-amber-100 text-amber-900 border-amber-300"
                            : "bg-gray-100 text-gray-600 border-gray-300"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap">
                      {formatDate(c.created_at)}
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {c.status !== "published" && (
                            <button
                              type="button"
                              onClick={() => updateStatus(c.id, "published")}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 text-white text-[10px] font-bold uppercase rounded-lg"
                            >
                              <CheckCircle2 size={12} /> Publish
                            </button>
                          )}
                          {c.status === "pending" && (
                            <button
                              type="button"
                              onClick={() => updateStatus(c.id, "dismissed")}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-gray-300 text-gray-700 text-[10px] font-bold uppercase rounded-lg"
                            >
                              <XCircle size={12} /> Dismiss
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(c.id)}
                            className="p-1.5 border border-red-200 text-red-700 hover:bg-red-50 rounded-lg"
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Issue Transparent Correction"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Linked Article (Optional)
            </label>
            <select
              value={form.article_id}
              onChange={(e) => {
                const art = articles.find((a) => a.id === e.target.value);
                setForm({
                  ...form,
                  article_id: e.target.value,
                  article_title: art?.title || form.article_title,
                });
              }}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Select Article --</option>
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Article / Notice Title *
            </label>
            <input
              type="text"
              required
              value={form.article_title}
              onChange={(e) => setForm({ ...form, article_title: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Correction Type
            </label>
            <select
              value={form.correction_type}
              onChange={(e) => setForm({ ...form, correction_type: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white"
            >
              <option value="clarification">Clarification</option>
              <option value="factual_error">Factual Error</option>
              <option value="attribution">Source / Name Attribution</option>
              <option value="typo">Typographical Correction</option>
              <option value="update">Developing Story Update</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Correction Summary *
            </label>
            <input
              type="text"
              required
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="e.g., Corrected spelling of speaker's name and event venue."
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
              Full Explanation *
            </label>
            <textarea
              rows={3}
              required
              value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })}
              placeholder="State clearly what was originally published and what has been corrected."
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 border border-gray-300 text-xs font-bold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
            >
              {saving ? "Publishing..." : "Publish Correction"}
            </button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
