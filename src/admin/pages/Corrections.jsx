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
      <div className="bg-white border-2 border-[#7A1424] p-8 max-w-2xl">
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
              ? "bg-red-50 border-[#A52A36] text-[#7A1424]"
              : "bg-emerald-50 border-emerald-700 text-emerald-900"
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="bg-white border-2 border-[#20232A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A1424]">
            Journalistic Accountability
          </p>
          <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase">
            Corrections &amp; Clarifications Desk
          </h2>
          <p className="text-xs text-gray-600 mt-1">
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
            className="inline-flex items-center gap-2 bg-[#7A1424] text-white px-5 py-3 text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] shrink-0"
          >
            <Plus size={16} /> Issue Correction
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white border-2 border-[#20232A] p-10 text-center text-sm font-serif italic text-gray-500">
          Loading corrections...
        </div>
      ) : corrections.length === 0 ? (
        <div className="bg-white border-2 border-[#20232A] p-10 text-center">
          <AlertOctagon size={32} className="mx-auto text-gray-300 mb-3" />
          <p className="font-serif font-bold text-[#20232A]">No correction notices logged.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {corrections.map((c) => (
            <div key={c.id} className="bg-white border-2 border-[#20232A] p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-[#7A1424] text-white">
                    {c.correction_type.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 border ${
                      c.status === "published"
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                        : c.status === "pending"
                        ? "bg-amber-100 text-amber-900 border-amber-300"
                        : "bg-gray-100 text-gray-600 border-gray-300"
                    }`}
                  >
                    {c.status}
                  </span>
                  <span className="text-xs text-gray-400">{formatDate(c.created_at)}</span>
                </div>
                <h3 className="font-serif font-bold text-lg text-[#20232A]">{c.article_title}</h3>
                <p className="text-sm font-semibold text-[#7A1424]">{c.summary}</p>
                <p className="text-xs text-gray-700 leading-relaxed">{c.details}</p>
                {c.reported_by && (
                  <p className="text-[11px] text-gray-500">Reported by: {c.reported_by}</p>
                )}
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-2 shrink-0">
                  {c.status !== "published" && (
                    <button
                      type="button"
                      onClick={() => updateStatus(c.id, "published")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white text-[11px] font-bold uppercase"
                    >
                      <CheckCircle2 size={13} /> Publish
                    </button>
                  )}
                  {c.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => updateStatus(c.id, "dismissed")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-gray-300 text-gray-700 text-[11px] font-bold uppercase"
                    >
                      <XCircle size={13} /> Dismiss
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="p-2 border border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ResponsiveModal
        isOpen={modalOpen}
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
              className="px-5 py-2 bg-[#7A1424] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
            >
              {saving ? "Publishing..." : "Publish Correction"}
            </button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
