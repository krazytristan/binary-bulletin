import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { formatDate, EDITORIAL_SECTIONS } from "../../utils/editorial";
import { hasPermission } from "../../utils/rbac";
import { checkTableExists, logActivity, createNotification } from "../../utils/cmsService";
import ResponsiveModal from "../../components/ResponsiveModal";
import ResponsiveFilterBar from "../../components/ResponsiveFilterBar";
import { AdminKpiCard } from "../components/AdminUI";
import {
  ClipboardList,
  Plus,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Send,
  Edit3,
  Trash2,
} from "lucide-react";

const EMPTY_ASSIGNMENT = {
  id: null,
  title: "",
  topic: "",
  objectives: "",
  section: "Campus News",
  writer_id: "",
  writer_name: "",
  editor_id: "",
  editor_name: "",
  article_id: "",
  deadline: "",
  priority: "normal",
  status: "assigned",
  submission_notes: "",
  editor_feedback: "",
};

const STATUS_BADGES = {
  assigned: "bg-slate-100 text-slate-800 border-slate-300",
  in_progress: "bg-blue-100 text-[#7A1324] border-blue-300",
  submitted: "bg-amber-100 text-amber-900 border-amber-300",
  revision_requested: "bg-orange-100 text-orange-900 border-orange-300",
  completed: "bg-emerald-100 text-emerald-900 border-emerald-300",
  cancelled: "bg-gray-100 text-gray-500 border-gray-300",
};

const PRIORITY_BADGES = {
  low: "bg-gray-100 text-gray-600 border-gray-300",
  normal: "bg-slate-100 text-slate-700 border-slate-300",
  high: "bg-amber-100 text-amber-900 border-amber-300",
  urgent: "bg-[#7A1324] text-white border-[#7A1324]",
};

export default function Assignments() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canManage = hasPermission(role, "manageAssignments");

  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [articles, setArticles] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_ASSIGNMENT);
  const [saving, setSaving] = useState(false);
  const [submitTarget, setSubmitTarget] = useState(null);
  const [submitNotes, setSubmitNotes] = useState("");
  const [submitArticleId, setSubmitArticleId] = useState("");
  const [feedbackTarget, setFeedbackTarget] = useState(null);
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackAction, setFeedbackAction] = useState("revision_requested");
  const [toast, setToast] = useState(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const exists = await checkTableExists("editorial_assignments");
      setTableReady(exists);
      if (!exists) {
        setLoading(false);
        return;
      }

      const [assignRes, profRes, artRes] = await Promise.all([
        supabase
          .from("editorial_assignments")
          .select("*")
          .order("deadline", { ascending: true }),
        supabase.from("profiles").select("id, full_name, role, assigned_section, is_active").order("full_name"),
        supabase.from("articles").select("id, title, status, author_id").order("created_at", { ascending: false }).limit(80),
      ]);

      setAssignments(assignRes.data || []);
      setProfiles((profRes.data || []).filter((p) => p.is_active !== false));
      setArticles(artRes.data || []);
    } catch (err) {
      console.error("Failed loading assignments:", err);
      showToast("error", "Could not load editorial assignments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isOverdue = (item) => {
    if (!item?.deadline) return false;
    if (["completed", "cancelled", "submitted"].includes(item.status)) return false;
    return new Date(item.deadline) < new Date();
  };

  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      if (!canManage && item.writer_id && user?.id && item.writer_id !== user.id && item.editor_id !== user.id) {
        // Writers see their own assignments; leaders see all
        return false;
      }
      if (onlyOverdue && !isOverdue(item)) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.title} ${item.topic} ${item.writer_name || ""} ${item.editor_name || ""} ${item.section}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assignments, canManage, user, onlyOverdue, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const relevant = canManage
      ? assignments
      : assignments.filter((a) => !user?.id || a.writer_id === user.id || a.editor_id === user.id);
    return {
      total: relevant.length,
      active: relevant.filter((a) => ["assigned", "in_progress"].includes(a.status)).length,
      submitted: relevant.filter((a) => a.status === "submitted").length,
      overdue: relevant.filter((a) => isOverdue(a)).length,
      completed: relevant.filter((a) => a.status === "completed").length,
    };
  }, [assignments, canManage, user]);

  const openCreateModal = () => {
    const defaultDeadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
    setForm({
      ...EMPTY_ASSIGNMENT,
      deadline: defaultDeadline,
      editor_id: profile?.id || "",
      editor_name: profile?.full_name || "",
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setForm({
      ...EMPTY_ASSIGNMENT,
      ...item,
      writer_id: item.writer_id || "",
      editor_id: item.editor_id || "",
      article_id: item.article_id || "",
      deadline: item.deadline ? new Date(item.deadline).toISOString().slice(0, 16) : "",
    });
    setModalOpen(true);
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    if (!form.title.trim() || !form.topic.trim() || !form.deadline) {
      showToast("error", "Title, topic, and submission deadline are required.");
      return;
    }

    setSaving(true);
    try {
      const selectedWriter = profiles.find((p) => p.id === form.writer_id);
      const selectedEditor = profiles.find((p) => p.id === form.editor_id);

      const payload = {
        title: form.title.trim(),
        topic: form.topic.trim(),
        objectives: form.objectives.trim() || null,
        section: form.section,
        writer_id: form.writer_id || null,
        writer_name: selectedWriter?.full_name || form.writer_name || null,
        editor_id: form.editor_id || null,
        editor_name: selectedEditor?.full_name || form.editor_name || null,
        article_id: form.article_id || null,
        deadline: new Date(form.deadline).toISOString(),
        priority: form.priority,
        status: form.status,
        updated_at: new Date().toISOString(),
      };

      if (form.id) {
        const { error } = await supabase
          .from("editorial_assignments")
          .update(payload)
          .eq("id", form.id);
        if (error) throw error;
        await logActivity({
          action: "Updated Assignment",
          userId: profile?.id,
          userName: profile?.full_name,
          userRole: role,
          entityType: "assignment",
          entityId: form.id,
          details: payload.title,
        });
        showToast("success", "Assignment updated.");
      } else {
        payload.created_by = profile?.id || null;
        const { data, error } = await supabase
          .from("editorial_assignments")
          .insert([payload])
          .select()
          .single();
        if (error) throw error;

        if (payload.writer_id) {
          await createNotification({
            title: "New Story Assignment",
            message: `You have been assigned "${payload.title}" (${payload.section}), due ${formatDate(payload.deadline)}.`,
            recipientId: payload.writer_id,
            notificationType: "assignment",
            entityType: "assignment",
            entityId: data?.id,
            link: "/admin-panel/assignments",
          });
        }

        await logActivity({
          action: "Created Assignment",
          userId: profile?.id,
          userName: profile?.full_name,
          userRole: role,
          entityType: "assignment",
          entityId: data?.id,
          details: `${payload.title} -> ${payload.writer_name || "Unassigned"}`,
        });
        showToast("success", "Story assignment created.");
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      console.error("Assignment save error:", err);
      showToast("error", err.message || "Failed to save assignment.");
    } finally {
      setSaving(false);
    }
  };

  const handleWriterSubmit = async (e) => {
    e.preventDefault();
    if (!submitTarget) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("editorial_assignments")
        .update({
          status: "submitted",
          submission_notes: submitNotes.trim() || null,
          article_id: submitArticleId || submitTarget.article_id || null,
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", submitTarget.id);
      if (error) throw error;

      if (submitTarget.editor_id) {
        await createNotification({
          title: "Assignment Submitted for Review",
          message: `${profile?.full_name || "Writer"} submitted "${submitTarget.title}".`,
          recipientId: submitTarget.editor_id,
          notificationType: "assignment",
          entityType: "assignment",
          entityId: submitTarget.id,
          link: "/admin-panel/assignments",
        });
      }

      await logActivity({
        action: "Submitted Assignment",
        userId: profile?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "assignment",
        entityId: submitTarget.id,
        details: submitTarget.title,
      });

      setSubmitTarget(null);
      setSubmitNotes("");
      setSubmitArticleId("");
      showToast("success", "Assignment submitted to editor.");
      await loadData();
    } catch (err) {
      showToast("error", err.message || "Submission failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditorFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackTarget || !canManage) return;
    setSaving(true);
    try {
      const updates = {
        status: feedbackAction,
        editor_feedback: feedbackText.trim() || null,
        updated_at: new Date().toISOString(),
      };
      if (feedbackAction === "completed") {
        updates.completed_at = new Date().toISOString();
      }
      const { error } = await supabase
        .from("editorial_assignments")
        .update(updates)
        .eq("id", feedbackTarget.id);
      if (error) throw error;

      if (feedbackTarget.writer_id) {
        await createNotification({
          title:
            feedbackAction === "completed"
              ? "Assignment Completed"
              : "Revision Requested on Assignment",
          message: `${profile?.full_name || "Editor"} updated "${feedbackTarget.title}": ${feedbackText.trim() || feedbackAction}`,
          recipientId: feedbackTarget.writer_id,
          notificationType: "assignment",
          entityType: "assignment",
          entityId: feedbackTarget.id,
          link: "/admin-panel/assignments",
        });
      }

      setFeedbackTarget(null);
      setFeedbackText("");
      showToast("success", "Feedback recorded and writer notified.");
      await loadData();
    } catch (err) {
      showToast("error", err.message || "Failed to update feedback.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!canManage) return;
    if (!window.confirm("Delete this editorial assignment? This cannot be undone.")) return;
    const { error } = await supabase.from("editorial_assignments").delete().eq("id", id);
    if (error) {
      showToast("error", error.message);
    } else {
      showToast("success", "Assignment deleted.");
      loadData();
    }
  };

  if (!tableReady) {
    return (
      <div className="bg-white border-2 border-[#7A1324] p-8 max-w-2xl">
        <h2 className="font-serif font-black text-2xl text-[#20232A] uppercase mb-3">
          Editorial Assignments Setup Required
        </h2>
        <p className="text-sm text-gray-700 mb-4 leading-relaxed">
          Run the migration script{" "}
          <code className="bg-[#F5F3EF] px-2 py-0.5 text-[#7A1324] font-mono text-xs">
            client/supabase/migrations/003_comprehensive_newsroom_upgrade.sql
          </code>{" "}
          in your Supabase SQL Editor to enable the Editorial Assignments table and backend RLS policies.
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

      {/* HEADER & ACTION */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            Newsroom Desk &bull; Story Tracking
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Editorial Assignments
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Assign stories to writers and editors, define objectives, set deadlines, and monitor overdue submissions.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
          >
            <Plus size={16} /> + New Assignment
          </button>
        )}
      </div>

      {/* KPI STRIP (Interactive Click-to-Filter) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          {
            label: "Total Assignments",
            value: stats.total,
            sub: "All pitches",
            icon: <ClipboardList size={16} />,
            active: statusFilter === "all" && !onlyOverdue,
            onClick: () => {
              setStatusFilter("all");
              setOnlyOverdue(false);
            },
          },
          {
            label: "In Progress",
            value: stats.active,
            sub: "Active drafts",
            icon: <Clock size={16} />,
            active: statusFilter === "in_progress" && !onlyOverdue,
            onClick: () => {
              setOnlyOverdue(false);
              setStatusFilter((prev) => (prev === "in_progress" ? "all" : "in_progress"));
            },
          },
          {
            label: "Submitted",
            value: stats.submitted,
            sub: "Ready for desk",
            icon: <Send size={16} />,
            active: statusFilter === "submitted" && !onlyOverdue,
            onClick: () => {
              setOnlyOverdue(false);
              setStatusFilter((prev) => (prev === "submitted" ? "all" : "submitted"));
            },
          },
          {
            label: "Overdue",
            value: stats.overdue,
            sub: stats.overdue > 0 ? "Needs action" : "On track",
            icon: <AlertTriangle size={16} />,
            highlight: stats.overdue > 0,
            active: onlyOverdue,
            onClick: () => {
              setStatusFilter("all");
              setOnlyOverdue((prev) => !prev);
            },
          },
          {
            label: "Completed",
            value: stats.completed,
            sub: "Finished",
            icon: <CheckCircle2 size={16} />,
            active: statusFilter === "completed" && !onlyOverdue,
            onClick: () => {
              setOnlyOverdue(false);
              setStatusFilter((prev) => (prev === "completed" ? "all" : "completed"));
            },
          },
        ].map((kpi, idx) => (
          <AdminKpiCard
            key={kpi.label}
            {...kpi}
            loading={loading}
            index={idx}
            actionLabel={kpi.active ? "CLEAR ×" : "FILTER →"}
          />
        ))}
      </div>

      {/* FILTERS */}
      <ResponsiveFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by title, topic, writer, or section..."
      >
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border-2 border-gray-300 bg-white px-3 py-2 text-xs font-bold uppercase text-[#20232A] outline-none focus:border-[#7A1324]"
        >
          <option value="all">All Statuses</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="submitted">Submitted</option>
          <option value="revision_requested">Revision Requested</option>
          <option value="completed">Completed</option>
        </select>
        <button
          type="button"
          onClick={() => setOnlyOverdue((p) => !p)}
          className={`px-3 py-2 text-xs font-bold uppercase border-2 transition ${
            onlyOverdue
              ? "bg-[#7A1324] text-white border-[#7A1324]"
              : "bg-white text-[#20232A] border-gray-300 hover:border-[#7A1324]"
          }`}
        >
          Overdue Only ({stats.overdue})
        </button>
      </ResponsiveFilterBar>

      {/* ASSIGNMENTS LIST */}
      {loading ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center text-sm font-serif italic text-gray-500">
          Loading editorial assignments...
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-10 text-center">
          <ClipboardList size={32} className="mx-auto text-gray-300 mb-3" />
          <p className="font-serif font-bold text-[#20232A]">No assignments match the current filter.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
          {/* Mobile / Tablet Cards (<lg) */}
          <div className="lg:hidden divide-y divide-gray-200">
            {filteredAssignments.map((item) => {
              const overdue = isOverdue(item);
              const isAssignedWriter = user?.id && item.writer_id === user.id;
              return (
                <div
                  key={`m-${item.id}`}
                  className={`p-4 space-y-2.5 ${overdue ? "bg-red-50/40" : ""}`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-[#F5F3EF] border border-gray-300 text-[#20232A] rounded">
                      {item.section}
                    </span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 border rounded ${STATUS_BADGES[item.status] || STATUS_BADGES.assigned}`}>
                      {item.status.replace(/_/g, " ")}
                    </span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 border rounded ${PRIORITY_BADGES[item.priority] || PRIORITY_BADGES.normal}`}>
                      {item.priority}
                    </span>
                    {overdue && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 bg-[#7A1324] text-white rounded">
                        <AlertTriangle size={10} /> Overdue
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif font-bold text-base text-[#20232A]">{item.title}</h3>
                  <p className="text-xs text-gray-600">{item.topic}</p>
                  <p className="text-[11px] text-gray-500">
                    Writer: <strong>{item.writer_name || "Unassigned"}</strong> &bull; Editor:{" "}
                    <strong>{item.editor_name || "Unassigned"}</strong> &bull; Due: {formatDate(item.deadline)}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(isAssignedWriter || canManage) && item.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitTarget(item);
                          setSubmitNotes(item.submission_notes || "");
                          setSubmitArticleId(item.article_id || "");
                        }}
                        className="px-3 py-1.5 bg-[#7A1324] text-white text-[11px] font-bold uppercase rounded-lg"
                      >
                        Submit
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackTarget(item);
                            setFeedbackText(item.editor_feedback || "");
                            setFeedbackAction("revision_requested");
                          }}
                          className="px-3 py-1.5 border border-[#20232A] text-[11px] font-bold uppercase rounded-lg"
                        >
                          Feedback
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="px-3 py-1.5 border border-gray-300 text-[11px] font-bold uppercase rounded-lg"
                        >
                          Edit
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full-Width Desktop Table (>=lg) */}
          <div className="hidden lg:block w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#20232A]/10 bg-white/50 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-5">Assignment &amp; Topic</th>
                  <th className="py-3 px-4">Section</th>
                  <th className="py-3 px-4">Writer</th>
                  <th className="py-3 px-4">Editor</th>
                  <th className="py-3 px-4">Deadline</th>
                  <th className="py-3 px-4">Priority / Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70">
                {filteredAssignments.map((item) => {
                  const overdue = isOverdue(item);
                  const isAssignedWriter = user?.id && item.writer_id === user.id;
                  return (
                    <tr key={item.id} className={`hover:bg-white/60 transition ${overdue ? "bg-red-50/35" : ""}`}>
                      <td className="py-3.5 px-5 max-w-xs">
                        <p className="font-serif font-bold text-sm text-[#20232A]">{item.title}</p>
                        <p className="text-[11px] text-gray-600 line-clamp-1 mt-0.5">{item.topic}</p>
                        {item.editor_feedback && (
                          <p className="text-[10px] text-[#7A1324] mt-1 line-clamp-1">
                            Feedback: {item.editor_feedback}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#7A1324] whitespace-nowrap">
                        {item.section}
                      </td>
                      <td className="py-3.5 px-4 text-gray-700 whitespace-nowrap">
                        {item.writer_name || "Unassigned"}
                      </td>
                      <td className="py-3.5 px-4 text-gray-700 whitespace-nowrap">
                        {item.editor_name || "Unassigned"}
                      </td>
                      <td className={`py-3.5 px-4 whitespace-nowrap ${overdue ? "text-[#7A1324] font-bold" : "text-gray-600"}`}>
                        {formatDate(item.deadline)}
                        {overdue && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#7A1324] text-white rounded">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 border rounded ${STATUS_BADGES[item.status] || STATUS_BADGES.assigned}`}>
                            {item.status.replace(/_/g, " ")}
                          </span>
                          <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 border rounded ${PRIORITY_BADGES[item.priority] || PRIORITY_BADGES.normal}`}>
                            {item.priority}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(isAssignedWriter || canManage) && item.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() => {
                                setSubmitTarget(item);
                                setSubmitNotes(item.submission_notes || "");
                                setSubmitArticleId(item.article_id || "");
                              }}
                              className="px-2.5 py-1.5 bg-[#7A1324] text-white text-[10px] font-bold uppercase rounded-lg hover:bg-[#A52A36]"
                            >
                              Submit
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setFeedbackTarget(item);
                                  setFeedbackText(item.editor_feedback || "");
                                  setFeedbackAction("revision_requested");
                                }}
                                className="px-2.5 py-1.5 border border-[#20232A] text-[#20232A] text-[10px] font-bold uppercase rounded-lg hover:bg-[#F5F3EF]"
                              >
                                Feedback
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 border border-gray-300 rounded-lg text-[#20232A] hover:border-[#7A1324]"
                                title="Edit"
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item.id)}
                                className="p-1.5 border border-red-200 rounded-lg text-red-700 hover:bg-red-50"
                                title="Delete"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ASSIGNMENT MODAL */}
      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit Editorial Assignment" : "New Editorial Assignment"}
      >
        <form onSubmit={handleSaveAssignment} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Assignment Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Coverage of Intramurals Opening Ceremony"
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                Section
              </label>
              <select
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none bg-white"
              >
                {EDITORIAL_SECTIONS.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                Priority
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none bg-white"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Story Topic / Angle *
            </label>
            <input
              type="text"
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="Specific focus, angle, or key event to cover"
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Editorial Objectives &amp; Verification Requirements
            </label>
            <textarea
              rows={3}
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
              placeholder="Required interviews, photo needs, word count target, sources to verify..."
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                Assign Writer
              </label>
              <select
                value={form.writer_id}
                onChange={(e) => setForm({ ...form, writer_id: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none bg-white"
              >
                <option value="">-- Select Writer --</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                Assign Editor
              </label>
              <select
                value={form.editor_id}
                onChange={(e) => setForm({ ...form, editor_id: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none bg-white"
              >
                <option value="">-- Select Editor --</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                Submission Deadline *
              </label>
              <input
                type="datetime-local"
                required
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none bg-white"
              >
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="submitted">Submitted</option>
                <option value="revision_requested">Revision Requested</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 border border-gray-300 text-xs font-bold uppercase tracking-wider text-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] disabled:opacity-50"
            >
              {saving ? "Saving..." : form.id ? "Update Assignment" : "Create Assignment"}
            </button>
          </div>
        </form>
      </ResponsiveModal>

      {/* WRITER SUBMISSION MODAL */}
      <ResponsiveModal
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title="Submit Completed Assignment"
      >
        <form onSubmit={handleWriterSubmit} className="space-y-4">
          <p className="text-sm font-serif font-bold text-[#20232A]">{submitTarget?.title}</p>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Link Draft/Submitted Article (Optional)
            </label>
            <select
              value={submitArticleId}
              onChange={(e) => setSubmitArticleId(e.target.value)}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white focus:border-[#7A1324] outline-none"
            >
              <option value="">-- Select an article --</option>
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Submission Notes &amp; Sources Verified
            </label>
            <textarea
              rows={4}
              value={submitNotes}
              onChange={(e) => setSubmitNotes(e.target.value)}
              placeholder="Summarize sources interviewed, photos attached, or notes for the editor..."
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSubmitTarget(null)}
              className="px-4 py-2 border border-gray-300 text-xs font-bold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
            >
              {saving ? "Submitting..." : "Submit to Editor"}
            </button>
          </div>
        </form>
      </ResponsiveModal>

      {/* EDITOR FEEDBACK MODAL */}
      <ResponsiveModal
        open={Boolean(feedbackTarget)}
        onClose={() => setFeedbackTarget(null)}
        title="Editorial Feedback & Decision"
      >
        <form onSubmit={handleEditorFeedback} className="space-y-4">
          <p className="text-sm font-serif font-bold text-[#20232A]">{feedbackTarget?.title}</p>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Decision
            </label>
            <select
              value={feedbackAction}
              onChange={(e) => setFeedbackAction(e.target.value)}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white focus:border-[#7A1324] outline-none"
            >
              <option value="revision_requested">Request Revisions</option>
              <option value="completed">Mark Assignment Completed</option>
              <option value="in_progress">Keep In Progress</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
              Editorial Feedback
            </label>
            <textarea
              rows={4}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Provide constructive copy-editing notes, fact-check questions, or approval remarks..."
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm focus:border-[#7A1324] outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFeedbackTarget(null)}
              className="px-4 py-2 border border-gray-300 text-xs font-bold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
            >
              {saving ? "Saving..." : "Save Decision"}
            </button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
