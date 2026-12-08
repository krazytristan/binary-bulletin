import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import {
  formatDate,
  parseArticleBlocks,
  estimateReadingTime,
} from "../../utils/editorial";
import { getStatusMeta, hasPermission } from "../../utils/rbac";
import { logActivity, createNotification, checkTableExists } from "../../utils/cmsService";
import SmartImage from "../../components/SmartImage";
import {
  CheckSquare,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MessageSquare,
  History,
  GitBranch,
  ShieldCheck,
  Send,
  FileText,
  Sparkles,
} from "lucide-react";

export default function ReviewCenter() {
  const { profile, role = "Staff Writer" } = useOutletContext() || {};
  const canReview = hasPermission(role, "reviewArticles");
  const canApprove = hasPermission(role, "approveArticles");
  const canPublish = hasPermission(role, "publishArticles");

  const [loading, setLoading] = useState(true);
  const [articles, setArticles] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [filterStatus, setFilterStatus] = useState("queue"); // queue | all
  const [activeTab, setActiveTab] = useState("article"); // article | comments | revisions | history

  const [comments, setComments] = useState([]);
  const [revisions, setRevisions] = useState([]);
  const [history, setHistory] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [factStatus, setFactStatus] = useState("unverified");
  const [factNotes, setFactNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Editorial completeness & grammar/structure checklist (local per review session)
  const [checklist, setChecklist] = useState({
    headlineAccurate: false,
    grammarChecked: false,
    sourcesAttributed: false,
    factsVerified: false,
    mediaCredited: false,
  });

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadArticles = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("articles")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setArticles(data || []);
      if (!selectedId && data && data.length > 0) {
        const firstQueued = data.find((a) =>
          ["pending_review", "in_review", "revision_required", "approved"].includes(a.status)
        );
        setSelectedId((firstQueued || data[0]).id);
      }
    } catch (err) {
      console.error("Review center load error:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const selectedArticle = useMemo(
    () => articles.find((a) => a.id === selectedId) || null,
    [articles, selectedId]
  );

  const loadArticleDetails = useCallback(async (article) => {
    if (!article?.id) return;
    setFactStatus(article.fact_check_status || "unverified");
    setFactNotes(article.fact_check_notes || "");
    setChecklist({
      headlineAccurate: Boolean(article.title && article.subheadline),
      grammarChecked: false,
      sourcesAttributed: false,
      factsVerified: article.fact_check_status === "verified",
      mediaCredited: Boolean(!article.image_url || article.image_credit),
    });

    const [hasComm, hasRev, hasApp] = await Promise.all([
      checkTableExists("editorial_comments"),
      checkTableExists("article_revisions"),
      checkTableExists("approval_history"),
    ]);

    const [commRes, revRes, appRes] = await Promise.all([
      hasComm
        ? supabase
            .from("editorial_comments")
            .select("*")
            .eq("article_id", article.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      hasRev
        ? supabase
            .from("article_revisions")
            .select("*")
            .eq("article_id", article.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      hasApp
        ? supabase
            .from("approval_history")
            .select("*")
            .eq("article_id", article.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    setComments(commRes.data || []);
    setRevisions(revRes.data || []);
    setHistory(appRes.data || []);
  }, []);

  useEffect(() => {
    if (selectedArticle) {
      loadArticleDetails(selectedArticle);
    }
  }, [selectedArticle, loadArticleDetails]);

  const queueList = useMemo(() => {
    if (filterStatus === "all") return articles;
    return articles.filter((a) =>
      ["pending_review", "in_review", "revision_required", "approved", "draft"].includes(a.status)
    );
  }, [articles, filterStatus]);

  const automatedChecks = useMemo(() => {
    if (!selectedArticle) return [];
    const words = (selectedArticle.content || "").trim().split(/\s+/).filter(Boolean).length;
    return [
      { label: "Headline present", ok: Boolean(selectedArticle.title?.trim()) },
      { label: "Subheadline / Deck present", ok: Boolean(selectedArticle.subheadline?.trim() || selectedArticle.excerpt?.trim()) },
      { label: "Author byline attributed", ok: Boolean(selectedArticle.author_name && selectedArticle.author_name !== "Campus Writer") },
      { label: "Body length (>= 120 words)", ok: words >= 120, detail: `${words} words` },
      { label: "Featured image & credit", ok: Boolean(!selectedArticle.image_url || (selectedArticle.image_caption && selectedArticle.image_credit)) },
    ];
  }, [selectedArticle]);

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || !selectedArticle) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("editorial_comments").insert([
        {
          article_id: selectedArticle.id,
          author_id: profile?.id || null,
          author_name: profile?.full_name || "Editor",
          author_role: role,
          comment: newComment.trim(),
          comment_type: "review_note",
        },
      ]);
      if (error) throw error;
      setNewComment("");
      await loadArticleDetails(selectedArticle);
      showToast("success", "Editorial comment posted.");
    } catch (err) {
      showToast("error", err.message || "Could not post editorial comment.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFactCheck = async () => {
    if (!selectedArticle || !canReview) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("articles")
        .update({
          fact_check_status: factStatus,
          fact_check_notes: factNotes.trim() || null,
          fact_checked_by: profile?.id || null,
          fact_checked_at: new Date().toISOString(),
        })
        .eq("id", selectedArticle.id);
      if (error) throw error;
      showToast("success", "Fact-checking status updated.");
      await loadArticles();
    } catch (err) {
      showToast("error", err.message || "Fact-check update failed (ensure migration 003 is applied).");
    } finally {
      setSaving(false);
    }
  };

  const handleTransitionStatus = async (nextStatus) => {
    if (!selectedArticle || !canReview) return;
    if (["approved", "rejected"].includes(nextStatus) && !canApprove) {
      showToast("error", "Your role cannot approve or reject submissions.");
      return;
    }
    if (nextStatus === "published" && !canPublish) {
      showToast("error", "Your role cannot publish articles.");
      return;
    }

    setSaving(true);
    try {
      const updates = {
        status: nextStatus,
        reviewed_by: profile?.id || null,
      };
      if (nextStatus === "approved") updates.approved_by = profile?.id || null;
      if (nextStatus === "published") {
        updates.published_by = profile?.id || null;
        updates.published_at = selectedArticle.published_at || new Date().toISOString();
      }

      const { error } = await supabase
        .from("articles")
        .update(updates)
        .eq("id", selectedArticle.id);
      if (error) throw error;

      // Record approval history
      await supabase.from("approval_history").insert([
        {
          article_id: selectedArticle.id,
          from_status: selectedArticle.status,
          to_status: nextStatus,
          actor_id: profile?.id || null,
          actor_name: profile?.full_name || "Editor",
          actor_role: role,
          note: decisionNote.trim() || null,
        },
      ]);

      if (selectedArticle.author_id) {
        await createNotification({
          title: `Article ${getStatusMeta(nextStatus).label}`,
          message: `"${selectedArticle.title}" was moved to ${getStatusMeta(nextStatus).label} by ${profile?.full_name || "Editor"}.`,
          recipientId: selectedArticle.author_id,
          notificationType: "review",
          entityType: "article",
          entityId: selectedArticle.id,
          link: "/admin-panel/articles",
        });
      }

      await logActivity({
        action: `Editorial Review -> ${nextStatus}`,
        userId: profile?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "article",
        entityId: selectedArticle.id,
        details: `${selectedArticle.title}${decisionNote ? ` (${decisionNote.trim()})` : ""}`,
      });

      setDecisionNote("");
      showToast("success", `Article moved to ${getStatusMeta(nextStatus).label}.`);
      await loadArticles();
    } catch (err) {
      showToast("error", err.message || "Status update failed.");
    } finally {
      setSaving(false);
    }
  };

  if (!canReview) {
    return (
      <div className="bg-white border-2 border-[#7A1324] p-8">
        <p className="font-serif font-bold text-[#7A1324]">
          You do not have permission to access the Editorial Review Center.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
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
            Editorial &bull; Desk &amp; Copy Editing
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Editorial Review Center
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Review submitted drafts, record revision feedback, and issue final publication sign-offs.
          </p>
        </div>
        <span className="font-mono text-xs font-bold uppercase tracking-wider tabular-nums px-3 py-1.5 rounded bg-[#F8FAFC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 shrink-0">
          {queueList.length} In Queue
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT QUEUE */}
        <div className="lg:col-span-4 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl flex flex-col max-h-[78vh] overflow-hidden">
          <div className="p-4 border-b border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#141417] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-sans font-semibold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <span>Review Queue</span>
                <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-neutral-200/70 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 tabular-nums">
                  {queueList.length}
                </span>
              </h2>
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border border-[#E2E8F0] dark:border-[#27272A] rounded-lg bg-white dark:bg-[#18181B] text-neutral-700 dark:text-neutral-200 px-2.5 py-1.5 font-mono text-[11px] uppercase outline-none focus:border-[#7A1324]"
            >
              <option value="queue">Active Queue</option>
              <option value="all">All Articles</option>
            </select>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#27272A] custom-scrollbar">
            {loading ? (
              <p className="p-6 text-xs font-serif italic text-gray-500">Loading submissions...</p>
            ) : queueList.length === 0 ? (
              <p className="p-6 text-xs font-serif italic text-gray-500">No submissions in queue.</p>
            ) : (
              queueList.map((item) => {
                const meta = getStatusMeta(item.status);
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left p-4 transition ${
                      active ? "bg-[#7A1324] text-white" : "hover:bg-[#F5F3EF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 border ${
                          active ? "bg-white text-[#7A1324] border-white" : meta.badge
                        }`}
                      >
                        {meta.label}
                      </span>
                      <span className={`text-[10px] ${active ? "text-white/80" : "text-gray-400"}`}>
                        {formatDate(item.created_at)}
                      </span>
                    </div>
                    <p className="font-serif font-bold text-sm line-clamp-2">{item.title}</p>
                    <p className={`text-[11px] mt-1 ${active ? "text-white/80" : "text-gray-500"}`}>
                      {item.category || "News"} &bull; {item.author_name || "Unattributed"}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT WORKSPACE */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedArticle ? (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-12 text-center">
              <FileText size={32} className="mx-auto text-gray-300 mb-3" />
              <p className="font-serif text-gray-600">Select an article from the review queue.</p>
            </div>
          ) : (
            <>
              {/* ARTICLE HEADER & TABS */}
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 bg-[#7A1324] text-white">
                      {selectedArticle.category || "News"}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border ${
                        getStatusMeta(selectedArticle.status).badge
                      }`}
                    >
                      {getStatusMeta(selectedArticle.status).label}
                    </span>
                  </div>
                  <span className="text-xs text-gray-500">
                    {estimateReadingTime(selectedArticle.content)} &bull; By{" "}
                    <strong>{selectedArticle.author_name || "Unattributed"}</strong>
                  </span>
                </div>

                <h2 className="font-serif font-black text-2xl text-[#20232A] leading-tight">
                  {selectedArticle.title}
                </h2>
                {selectedArticle.subheadline && (
                  <p className="font-serif italic text-gray-600 mt-1">{selectedArticle.subheadline}</p>
                )}

                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-200">
                  {[
                    { id: "article", label: "Article Copy", icon: <FileText size={13} /> },
                    { id: "comments", label: `Editorial Notes (${comments.length})`, icon: <MessageSquare size={13} /> },
                    { id: "revisions", label: `Revisions (${revisions.length})`, icon: <History size={13} /> },
                    { id: "history", label: `Approval History (${history.length})`, icon: <GitBranch size={13} /> },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border transition ${
                        activeTab === t.id
                          ? "bg-[#20232A] text-white border-[#20232A]"
                          : "bg-white text-[#20232A] border-gray-300 hover:border-[#7A1324]"
                      }`}
                    >
                      {t.icon} {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB CONTENT */}
              {activeTab === "article" && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  <div className="xl:col-span-7 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 space-y-4">
                    {selectedArticle.image_url && (
                      <figure>
                        <SmartImage
                          src={selectedArticle.image_url}
                          alt={selectedArticle.title}
                          mode="article"
                          fit="contain"
                          containerClassName="w-full max-h-[320px] bg-[#F5F3EF] border border-gray-200"
                        />
                        {(selectedArticle.image_caption || selectedArticle.image_credit) && (
                          <figcaption className="text-[11px] text-gray-500 mt-1.5">
                            {selectedArticle.image_caption}{" "}
                            {selectedArticle.image_credit && (
                              <span className="font-semibold">({selectedArticle.image_credit})</span>
                            )}
                          </figcaption>
                        )}
                      </figure>
                    )}
                    <div className="space-y-3 font-sans text-sm leading-relaxed text-[#20232A]">
                      {parseArticleBlocks(selectedArticle.content, {
                        category: selectedArticle.category,
                      }).map((blk, i) =>
                        blk.type === "heading" ? (
                          <h3 key={i} className="font-serif font-bold text-lg text-[#7A1324] pt-2">
                            {blk.text}
                          </h3>
                        ) : blk.type === "quote" ? (
                          <blockquote
                            key={i}
                            className="border-l-4 border-[#7A1324] pl-4 italic font-serif text-gray-700"
                          >
                            {blk.text}
                          </blockquote>
                        ) : (
                          <p key={i}>{blk.text}</p>
                        )
                      )}
                    </div>
                  </div>

                  {/* CHECKLIST + FACT-CHECK + DECISION */}
                  <div className="xl:col-span-5 space-y-4">
                    {/* COMPLETENESS & GRAMMAR CHECKLIST */}
                    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-4 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-[#7A1324] flex items-center gap-1.5">
                        <Sparkles size={14} /> Completeness &amp; Quality Checks
                      </h3>
                      <div className="space-y-1.5">
                        {automatedChecks.map((c) => (
                          <div key={c.label} className="flex items-center justify-between text-xs">
                            <span className="text-gray-700">{c.label}</span>
                            <span className={c.ok ? "text-emerald-700 font-bold" : "text-amber-700 font-bold"}>
                              {c.ok ? "Pass" : "Check"} {c.detail ? `(${c.detail})` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="pt-2 border-t border-gray-200 space-y-2">
                        {[
                          { key: "grammarChecked", label: "Grammar, spelling & AP/campus style reviewed" },
                          { key: "sourcesAttributed", label: "Sources, quotes & names attributed accurately" },
                          { key: "factsVerified", label: "Dates, figures & institutional claims verified" },
                        ].map((item) => (
                          <label key={item.key} className="flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checklist[item.key]}
                              onChange={(e) =>
                                setChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                              }
                              className="mt-0.5 accent-[#7A1324]"
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* FACT-CHECKING STATUS */}
                    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-4 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-[#7A1324] flex items-center gap-1.5">
                        <ShieldCheck size={14} /> Fact-Checking Desk
                      </h3>
                      <select
                        value={factStatus}
                        onChange={(e) => setFactStatus(e.target.value)}
                        className="w-full border-2 border-gray-300 px-3 py-2 text-xs font-bold bg-white focus:border-[#7A1324] outline-none"
                      >
                        <option value="unverified">Unverified</option>
                        <option value="in_verification">In Verification</option>
                        <option value="verified">Verified</option>
                      </select>
                      <textarea
                        rows={2}
                        value={factNotes}
                        onChange={(e) => setFactNotes(e.target.value)}
                        placeholder="Verification sources or fact-check notes..."
                        className="w-full border-2 border-gray-300 px-3 py-2 text-xs focus:border-[#7A1324] outline-none"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveFactCheck}
                        className="w-full py-2 border-2 border-[#20232A] text-[11px] font-bold uppercase tracking-wider hover:bg-[#20232A] hover:text-white transition"
                      >
                        Save Fact-Check Status
                      </button>
                    </div>

                    {/* EDITORIAL DECISION */}
                    <div className="bg-white border-2 border-[#7A1324] p-4 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-[#7A1324] flex items-center gap-1.5">
                        <CheckSquare size={14} /> Editorial Decision
                      </h3>
                      <textarea
                        rows={2}
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                        placeholder="Optional note for approval history or revision request..."
                        className="w-full border-2 border-gray-300 px-3 py-2 text-xs focus:border-[#7A1324] outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleTransitionStatus("in_review")}
                          className="py-2 px-2 border border-blue-300 bg-blue-50 text-[#7A1324] text-[10px] font-bold uppercase tracking-wider hover:bg-blue-100"
                        >
                          Mark In Review
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleTransitionStatus("revision_required")}
                          className="py-2 px-2 border border-orange-300 bg-orange-50 text-orange-900 text-[10px] font-bold uppercase tracking-wider hover:bg-orange-100 inline-flex items-center justify-center gap-1"
                        >
                          <AlertTriangle size={12} /> Request Revision
                        </button>
                        {canApprove && (
                          <>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleTransitionStatus("approved")}
                              className="py-2 px-2 bg-teal-700 text-white text-[10px] font-bold uppercase tracking-wider hover:bg-teal-800 inline-flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 size={12} /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleTransitionStatus("rejected")}
                              className="py-2 px-2 bg-red-700 text-white text-[10px] font-bold uppercase tracking-wider hover:bg-red-800 inline-flex items-center justify-center gap-1"
                            >
                              <XCircle size={12} /> Reject
                            </button>
                          </>
                        )}
                      </div>
                      {canPublish && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleTransitionStatus("published")}
                          className="w-full py-2.5 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] transition"
                        >
                          Publish Now
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "comments" && (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 space-y-4">
                  <form onSubmit={handleAddComment} className="flex gap-2">
                    <input
                      type="text"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Add internal editorial review note..."
                      className="flex-1 border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <Send size={13} /> Post
                    </button>
                  </form>
                  <div className="divide-y divide-gray-200">
                    {comments.length === 0 ? (
                      <p className="text-xs font-serif italic text-gray-500 py-4">No editorial comments yet.</p>
                    ) : (
                      comments.map((c) => (
                        <div key={c.id} className="py-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#20232A]">
                              {c.author_name}{" "}
                              <span className="text-[#7A1324] font-normal">({c.author_role || "Staff"})</span>
                            </span>
                            <span className="text-gray-400">{formatDate(c.created_at)}</span>
                          </div>
                          <p className="text-sm text-gray-700 mt-1">{c.comment}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === "revisions" && (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 divide-y divide-gray-200">
                  {revisions.length === 0 ? (
                    <p className="text-xs font-serif italic text-gray-500">No revision snapshots recorded yet.</p>
                  ) : (
                    revisions.map((r) => (
                      <div key={r.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#20232A]">{r.title}</span>
                          <span className="text-gray-400">{formatDate(r.created_at)}</span>
                        </div>
                        <p className="text-xs text-gray-600">
                          Edited by <strong>{r.edited_by_name || "Staff"}</strong> &bull;{" "}
                          {r.revision_note || "Snapshot saved"}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "history" && (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 divide-y divide-gray-200">
                  {history.length === 0 ? (
                    <p className="text-xs font-serif italic text-gray-500">No approval transitions recorded yet.</p>
                  ) : (
                    history.map((h) => (
                      <div key={h.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                        <div>
                          <p className="font-bold text-[#20232A]">
                            {h.from_status || "new"} &rarr;{" "}
                            <span className="text-[#7A1324]">{h.to_status}</span>
                          </p>
                          <p className="text-gray-600 mt-0.5">
                            By {h.actor_name} ({h.actor_role || "Editor"})
                            {h.note ? ` — "${h.note}"` : ""}
                          </p>
                        </div>
                        <span className="text-gray-400 shrink-0">{formatDate(h.created_at)}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
