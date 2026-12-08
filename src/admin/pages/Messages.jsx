import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import {
  AdminPageHeader,
  AdminKpiCard,
  AdminKpiGrid,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from "../components/AdminUI";
import {
  Mail,
  MailOpen,
  Trash2,
  Clock,
  Loader2,
  Printer,
  AtSign,
  Download,
  Plus,
  Search,
  CheckSquare,
  Square,
  ArrowLeft,
  Send,
  FilePlus2,
  CheckCircle2,
  Archive,
  MessageSquareText,
  StickyNote,
  ChevronDown,
  ChevronUp,
  X,
  Inbox,
  Award,
  Sparkles,
  AlertTriangle,
} from "lucide-react";

const LOCAL_META_KEY = "bb_reader_letters_meta_v1";

const SENDER_TYPES = ["Student", "Faculty", "Alumni", "Community"];

const STATUS_STYLES = {
  unread:
    "bg-[#7A1324]/10 text-[#7A1324] border-[#7A1324]/25 dark:bg-[#7A1324]/25 dark:text-rose-300 dark:border-rose-500/30",
  read:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700",
  selected:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/40",
  replied:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-700/40",
  archived:
    "bg-neutral-100 text-neutral-500 border-neutral-200 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800",
};

const SENDER_BADGE_STYLES = {
  Student:
    "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50",
  Faculty:
    "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/50",
  Alumni:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
  Community:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
  Reader:
    "bg-slate-100 text-slate-600 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700",
};

function loadLocalMeta() {
  try {
    const raw = localStorage.getItem(LOCAL_META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalMeta(metaMap) {
  try {
    localStorage.setItem(LOCAL_META_KEY, JSON.stringify(metaMap));
  } catch {
    // ignore storage quota errors
  }
}

function inferSenderType(msg) {
  if (msg.sender_type && SENDER_TYPES.includes(msg.sender_type)) {
    return msg.sender_type;
  }
  const email = (msg.email || "").toLowerCase();
  const body = `${msg.subject || ""} ${msg.message || ""}`.toLowerCase();
  if (email.includes("faculty") || body.includes("professor") || body.includes("dean") || body.includes("faculty")) {
    return "Faculty";
  }
  if (body.includes("alumni") || body.includes("batch ")) {
    return "Alumni";
  }
  if (email.endsWith(".edu.ph") || email.includes("student") || body.includes("bs ") || body.includes("grade ")) {
    return "Student";
  }
  return "Community";
}

function resolveLetterStatus(msg) {
  if (msg.status) return msg.status;
  return msg.is_read ? "read" : "unread";
}

export default function Messages() {
  const navigate = useNavigate();
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "moderateComments");
  const canPromote =
    hasPermission(role, "reviewArticles") ||
    hasPermission(role, "createArticles") ||
    canDelete;

  const [messages, setMessages] = useState([]);
  const [localMeta, setLocalMeta] = useState(() => loadLocalMeta());
  const [loading, setLoading] = useState(true);
  const [selectedMessageId, setSelectedMessageId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  // Filters
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [senderFilter, setSenderFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Desk composer & action states
  const [composerOpen, setComposerOpen] = useState(true);
  const [replyDraft, setReplyDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [savingAction, setSavingAction] = useState(null);
  const [promoting, setPromoting] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState(null);

  // Modals
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    name: "",
    email: "",
    sender_type: "Student",
    subject: "",
    message: "",
    status: "unread",
  });
  const [submittingManual, setSubmittingManual] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // null | { ids: string[], label: string }

  const showToast = (text, tone = "success") => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    fetchMessages();

    const channel = supabase
      .channel("messages-inbox")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        () => {
          fetchMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchMessages = async () => {
    if (messages.length === 0) setLoading(true);

    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error) {
      setMessages(data || []);
    }
    setLoading(false);
  };

  // Merge DB rows with local fallback metadata (status, sender_type, reply_text, internal_note)
  const enrichedMessages = useMemo(() => {
    return messages.map((m) => {
      const meta = localMeta[m.id] || {};
      const merged = {
        ...m,
        status: m.status || meta.status || (m.is_read ? "read" : "unread"),
        sender_type: m.sender_type || meta.sender_type || inferSenderType(m),
        reply_text: m.reply_text ?? meta.reply_text ?? "",
        internal_note: m.internal_note ?? meta.internal_note ?? "",
      };
      return merged;
    });
  }, [messages, localMeta]);

  const selectedMessage = useMemo(
    () => enrichedMessages.find((m) => m.id === selectedMessageId) || null,
    [enrichedMessages, selectedMessageId]
  );

  // Sync composer drafts when active message changes
  useEffect(() => {
    if (selectedMessage) {
      setReplyDraft(selectedMessage.reply_text || "");
      setNoteDraft(selectedMessage.internal_note || "");
    } else {
      setReplyDraft("");
      setNoteDraft("");
    }
  }, [selectedMessage]);

  // Persist extended fields with graceful fallback to core columns + localStorage
  const persistMessageUpdate = async (id, fullPatch, corePatch = {}) => {
    // Update local fallback metadata immediately
    const metaKeys = ["status", "sender_type", "reply_text", "internal_note"];
    const nextMetaPatch = {};
    metaKeys.forEach((k) => {
      if (fullPatch[k] !== undefined) nextMetaPatch[k] = fullPatch[k];
    });

    if (Object.keys(nextMetaPatch).length > 0) {
      setLocalMeta((prev) => {
        const updated = {
          ...prev,
          [id]: { ...(prev[id] || {}), ...nextMetaPatch },
        };
        saveLocalMeta(updated);
        return updated;
      });
    }

    // Attempt full Supabase update
    const { error } = await supabase
      .from("messages")
      .update(fullPatch)
      .eq("id", id);

    if (error) {
      // Graceful fallback if extended columns do not exist in schema
      if (Object.keys(corePatch).length > 0) {
        const { error: coreErr } = await supabase
          .from("messages")
          .update(corePatch)
          .eq("id", id);
        if (coreErr) {
          showToast("Failed to update letter: " + coreErr.message, "error");
          return false;
        }
      }
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...fullPatch, ...corePatch } : m))
    );
    return true;
  };

  const handleSelectMessage = async (msg) => {
    setSelectedMessageId(msg.id);

    if (!msg.is_read) {
      const nextStatus = msg.status === "unread" ? "read" : msg.status;
      await persistMessageUpdate(
        msg.id,
        { is_read: true, status: nextStatus },
        { is_read: true }
      );
    }
  };

  const toggleReadStatus = async (msg) => {
    const nextRead = !msg.is_read;
    const nextStatus = nextRead
      ? msg.status === "unread"
        ? "read"
        : msg.status
      : "unread";

    await persistMessageUpdate(
      msg.id,
      { is_read: nextRead, status: nextStatus },
      { is_read: nextRead }
    );
    showToast(nextRead ? "Marked as read" : "Marked as unread");
  };

  const handleStatusChange = async (msg, newStatus, label) => {
    setSavingAction(newStatus);
    const isRead = newStatus === "unread" ? false : true;
    const ok = await persistMessageUpdate(
      msg.id,
      { status: newStatus, is_read: isRead },
      { is_read: isRead }
    );
    if (ok) {
      showToast(label || `Letter marked as ${newStatus}`);
    }
    setSavingAction(null);
  };

  const handleSenderTypeChange = async (msg, newType) => {
    const ok = await persistMessageUpdate(msg.id, { sender_type: newType }, {});
    if (ok) {
      showToast(`Sender verified as ${newType}`);
    }
  };

  const handleSaveReply = async () => {
    if (!selectedMessage) return;
    if (!replyDraft.trim()) {
      showToast("Enter a reply message first.", "error");
      return;
    }
    setSavingAction("reply");
    const ok = await persistMessageUpdate(
      selectedMessage.id,
      { reply_text: replyDraft.trim(), status: "replied", is_read: true },
      { is_read: true }
    );
    if (ok) {
      await logActivity({
        action: `Logged reply to reader letter #${selectedMessage.id}`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "message",
        entityId: selectedMessage.id,
      });
      showToast("Reply saved and letter marked as replied.");
    }
    setSavingAction(null);
  };

  const handleSaveNote = async () => {
    if (!selectedMessage) return;
    setSavingAction("note");
    const ok = await persistMessageUpdate(
      selectedMessage.id,
      { internal_note: noteDraft.trim() },
      {}
    );
    if (ok) {
      showToast("Internal editorial note saved.");
    }
    setSavingAction(null);
  };

  const handlePromoteToDraft = async () => {
    if (!selectedMessage || !canPromote) return;
    setPromoting(true);

    const baseTitle =
      selectedMessage.subject?.trim() ||
      `Letter to the Editor: ${selectedMessage.name}`;
    const slug = `${baseTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${Date.now().toString().slice(-4)}`;

    const formattedContent = `<p><em>Reader Letter submitted by <strong>${selectedMessage.name}</strong> (${selectedMessage.sender_type})</em></p><blockquote>${selectedMessage.message.replace(/\n/g, "<br/>")}</blockquote>`;

    const fullPayload = {
      title: baseTitle,
      slug,
      category: "Opinion",
      status: "draft",
      excerpt: selectedMessage.message.slice(0, 180),
      content: formattedContent,
      author_id: user?.id || null,
      author_name: selectedMessage.name,
    };

    let insertRes = await supabase
      .from("articles")
      .insert([fullPayload])
      .select()
      .single();

    // Fallback in case articles schema uses different optional columns
    if (insertRes.error) {
      insertRes = await supabase
        .from("articles")
        .insert([
          {
            title: baseTitle,
            slug,
            category: "Opinion",
            status: "draft",
            excerpt: selectedMessage.message.slice(0, 180),
            content: formattedContent,
            author_id: user?.id || null,
          },
        ])
        .select()
        .single();
    }

    if (insertRes.error) {
      showToast("Could not promote letter: " + insertRes.error.message, "error");
      setPromoting(false);
      return;
    }

    await persistMessageUpdate(
      selectedMessage.id,
      { status: "selected", is_read: true },
      { is_read: true }
    );

    await logActivity({
      action: `Promoted reader letter #${selectedMessage.id} to Opinion draft`,
      userId: user?.id,
      userName: profile?.full_name,
      userRole: role,
      entityType: "article",
      entityId: insertRes.data?.id,
    });

    setPromoting(false);
    navigate(`/admin-panel/articles?edit=${insertRes.data.id}`);
  };

  const executeDelete = async (ids) => {
    if (!canDelete) {
      showToast("Your role does not permit deleting reader letters.", "error");
      setDeleteTarget(null);
      return;
    }

    setDeleting(ids[0]);
    const { data, error } = await supabase
      .from("messages")
      .delete()
      .in("id", ids)
      .select();

    if (error) {
      showToast("Error deleting letter(s): " + error.message, "error");
    } else if (data && data.length === 0) {
      showToast(
        "Permission Denied: Check Row Level Security (RLS) DELETE policies for 'messages'.",
        "error"
      );
    } else {
      await logActivity({
        action:
          ids.length === 1
            ? `Deleted reader letter #${ids[0]}`
            : `Bulk deleted ${ids.length} reader letters`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "message",
        entityId: ids[0],
      });

      setMessages((prev) => prev.filter((m) => !ids.includes(m.id)));
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      if (selectedMessageId && ids.includes(selectedMessageId)) {
        setSelectedMessageId(null);
      }
      showToast(
        ids.length === 1
          ? "Letter permanently deleted."
          : `${ids.length} letters permanently deleted.`
      );
    }

    setDeleting(null);
    setDeleteTarget(null);
  };

  const handleBulkStatus = async (newStatus, label) => {
    if (selectedIds.length === 0) return;
    setSavingAction(`bulk-${newStatus}`);
    const isRead = newStatus !== "unread";

    for (const id of selectedIds) {
      // eslint-disable-next-line no-await-in-loop
      await persistMessageUpdate(
        id,
        { status: newStatus, is_read: isRead },
        { is_read: isRead }
      );
    }

    showToast(`${selectedIds.length} letter(s) ${label}`);
    setSelectedIds([]);
    setSavingAction(null);
  };

  const handleLogManualLetter = async (e) => {
    e.preventDefault();
    if (!manualForm.name.trim() || !manualForm.message.trim()) {
      showToast("Sender name and letter body are required.", "error");
      return;
    }
    setSubmittingManual(true);

    const isRead = manualForm.status !== "unread";
    const fullRow = {
      name: manualForm.name.trim(),
      email: manualForm.email.trim() || "manual-submission@campus.local",
      subject: manualForm.subject.trim() || "Letter to the Editor (Manual Log)",
      message: manualForm.message.trim(),
      is_read: isRead,
      status: manualForm.status,
      sender_type: manualForm.sender_type,
    };

    let res = await supabase.from("messages").insert([fullRow]).select().single();

    if (res.error) {
      res = await supabase
        .from("messages")
        .insert([
          {
            name: fullRow.name,
            email: fullRow.email,
            subject: fullRow.subject,
            message: fullRow.message,
            is_read: fullRow.is_read,
          },
        ])
        .select()
        .single();
    }

    if (res.error) {
      showToast("Failed to log letter: " + res.error.message, "error");
      setSubmittingManual(false);
      return;
    }

    if (res.data?.id) {
      setLocalMeta((prev) => {
        const updated = {
          ...prev,
          [res.data.id]: {
            status: manualForm.status,
            sender_type: manualForm.sender_type,
          },
        };
        saveLocalMeta(updated);
        return updated;
      });
      setMessages((prev) => [res.data, ...prev]);
      setSelectedMessageId(res.data.id);
    }

    await logActivity({
      action: `Logged manual reader letter from ${fullRow.name}`,
      userId: user?.id,
      userName: profile?.full_name,
      userRole: role,
      entityType: "message",
      entityId: res.data?.id,
    });

    setManualForm({
      name: "",
      email: "",
      sender_type: "Student",
      subject: "",
      message: "",
      status: "unread",
    });
    setManualModalOpen(false);
    setSubmittingManual(false);
    showToast("Manual letter logged to correspondence queue.");
  };

  const handleExportLogs = () => {
    const rows = filteredMessages;
    const headers = [
      "ID",
      "Date",
      "Name",
      "Email",
      "Sender Type",
      "Subject",
      "Status",
      "Message",
    ];
    const escapeCsv = (val) =>
      `"${String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const csv = [
      headers.join(","),
      ...rows.map((r) =>
        [
          r.id,
          new Date(r.created_at).toISOString(),
          r.name,
          r.email,
          r.sender_type,
          r.subject || "Letter to the Editor",
          resolveLetterStatus(r),
          r.message,
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reader-letters-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} letter(s) to CSV.`);
  };

  // KPI Metrics
  const kpiStats = useMemo(() => {
    const total = enrichedMessages.length;
    const unread = enrichedMessages.filter(
      (m) => !m.is_read || resolveLetterStatus(m) === "unread"
    ).length;
    const selected = enrichedMessages.filter(
      (m) => resolveLetterStatus(m) === "selected"
    ).length;
    const repliedOrArchived = enrichedMessages.filter((m) => {
      const st = resolveLetterStatus(m);
      return st === "replied" || st === "archived";
    }).length;
    return { total, unread, selected, repliedOrArchived };
  }, [enrichedMessages]);

  // Filtered Messages
  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedMessages.filter((m) => {
      const st = resolveLetterStatus(m);
      if (statusFilter === "UNREAD" && m.is_read && st !== "unread") return false;
      if (statusFilter === "SELECTED" && st !== "selected") return false;
      if (statusFilter === "REPLIED" && st !== "replied") return false;
      if (statusFilter === "ARCHIVED" && st !== "archived") return false;
      if (
        statusFilter === "REPLIED_OR_ARCHIVED" &&
        st !== "replied" &&
        st !== "archived"
      )
        return false;

      if (senderFilter !== "ALL" && m.sender_type !== senderFilter) return false;

      if (q) {
        const hay = `${m.name || ""} ${m.email || ""} ${m.subject || ""} ${
          m.message || ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedMessages, statusFilter, senderFilter, searchQuery]);

  const allFilteredSelected =
    filteredMessages.length > 0 &&
    filteredMessages.every((m) => selectedIds.includes(m.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredMessages.map((m) => m.id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-24">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl border shadow-lg backdrop-blur-md flex items-center gap-2.5 text-xs font-mono uppercase tracking-wider animate-in fade-in slide-in-from-top-2 ${
            toast.tone === "error"
              ? "bg-red-950/90 text-red-100 border-red-700"
              : "bg-[#18181B]/95 text-white border-[#7A1324]/60"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              toast.tone === "error" ? "bg-red-400" : "bg-emerald-400"
            }`}
          />
          {toast.text}
        </div>
      )}

      {/* Standardized Top Page Header */}
      <AdminPageHeader
        section="ENGAGEMENT & STANDARDS • LETTERS TO THE EDITOR"
        title="READER LETTERS"
        subtitle="Review campus correspondence, verify student and faculty senders, reply directly, and promote selected letters for publication."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportLogs}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <Download size={14} />
              EXPORT LOGS
            </button>
            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              <Plus size={14} />
              LOG MANUAL LETTER
            </button>
          </>
        }
      />

      {/* 4-Card Glassmorphic KPI Strip */}
      <AdminKpiGrid columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          index={0}
          label="TOTAL SUBMISSIONS"
          value={kpiStats.total}
          sub="All campus correspondence"
          icon={Inbox}
          active={statusFilter === "ALL"}
          onClick={() => setStatusFilter("ALL")}
        />
        <AdminKpiCard
          index={1}
          label="UNREAD / PENDING"
          value={kpiStats.unread}
          sub="Awaiting editorial review"
          icon={Mail}
          highlight={kpiStats.unread > 0}
          active={statusFilter === "UNREAD"}
          onClick={() => setStatusFilter("UNREAD")}
        />
        <AdminKpiCard
          index={2}
          label="SELECTED FOR PRINT / WEB"
          value={kpiStats.selected}
          sub="Approved for Letters Column"
          icon={Award}
          active={statusFilter === "SELECTED"}
          onClick={() => setStatusFilter("SELECTED")}
        />
        <AdminKpiCard
          index={3}
          label="REPLIED / ARCHIVED"
          value={kpiStats.repliedOrArchived}
          sub="Completed correspondence"
          icon={CheckCircle2}
          active={statusFilter === "REPLIED_OR_ARCHIVED"}
          onClick={() => setStatusFilter("REPLIED_OR_ARCHIVED")}
        />
      </AdminKpiGrid>

      {/* Frosted Filter & Search Toolbar */}
      <div className="backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-4 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "ALL", label: "ALL" },
              { id: "UNREAD", label: "UNREAD" },
              { id: "SELECTED", label: "SELECTED FOR PRINT" },
              { id: "REPLIED", label: "REPLIED" },
              { id: "ARCHIVED", label: "ARCHIVED" },
            ].map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider transition-all ${
                    active
                      ? "bg-[#7A1324] text-white shadow-sm"
                      : "bg-slate-100/80 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-300 hover:bg-slate-200/80 dark:hover:bg-neutral-700"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Search + Sender Type + Select All */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sender, email, or letter..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1324]"
              />
            </div>

            <select
              value={senderFilter}
              onChange={(e) => setSenderFilter(e.target.value)}
              aria-label="Filter by sender type"
              className="px-3 py-2 text-xs font-mono uppercase tracking-wider bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-700 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
            >
              <option value="ALL">ALL SENDERS</option>
              {SENDER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.toUpperCase()}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 transition-colors"
            >
              {allFilteredSelected ? (
                <CheckSquare size={14} className="text-[#7A1324]" />
              ) : (
                <Square size={14} className="text-neutral-400" />
              )}
              SELECT ALL
            </button>
          </div>
        </div>
      </div>

      {/* 5/7 Split Pane Correspondence Queue & Reading Desk */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Pane: Correspondence Queue */}
        <div
          className={`lg:col-span-5 flex-col backdrop-blur-md bg-white/80 dark:bg-[#18181B]/75 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] ${
            selectedMessage ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between bg-slate-50/70 dark:bg-neutral-900/50">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              CORRESPONDENCE QUEUE ({filteredMessages.length})
            </span>
            {selectedIds.length > 0 && (
              <span className="font-mono text-[10px] font-bold uppercase text-[#7A1324] dark:text-rose-400">
                {selectedIds.length} SELECTED
              </span>
            )}
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-neutral-800 max-h-[680px] overflow-y-auto">
            {loading ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="animate-spin text-[#7A1324]" size={24} />
                <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                  Loading correspondence...
                </span>
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Mail className="mx-auto text-neutral-300 dark:text-neutral-700" size={32} />
                <p className="font-serif italic text-sm text-neutral-500 dark:text-neutral-400">
                  No reader letters match the current filter.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const status = resolveLetterStatus(msg);
                const isSelected = selectedMessageId === msg.id;
                const isChecked = selectedIds.includes(msg.id);
                const isUnread = !msg.is_read || status === "unread";

                return (
                  <div
                    key={msg.id}
                    onClick={() => handleSelectMessage(msg)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectMessage(msg);
                      }
                    }}
                    className={`w-full text-left p-4 transition-all flex gap-3 relative cursor-pointer group ${
                      isSelected
                        ? "bg-[#FAF9F6] dark:bg-neutral-800/70"
                        : "hover:bg-slate-50/80 dark:hover:bg-neutral-900/40"
                    }`}
                  >
                    {isUnread && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#7A1324]" />
                    )}

                    {/* Multi-select checkbox */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectOne(msg.id);
                      }}
                      aria-label={`Select letter from ${msg.name}`}
                      className="mt-0.5 shrink-0 text-neutral-400 hover:text-[#7A1324]"
                    >
                      {isChecked ? (
                        <CheckSquare size={16} className="text-[#7A1324]" />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isUnread && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#7A1324] shrink-0"
                              title="Unread"
                            />
                          )}
                          <span
                            className={`text-sm truncate ${
                              isUnread
                                ? "font-bold text-neutral-900 dark:text-white"
                                : "font-medium text-neutral-700 dark:text-neutral-300"
                            }`}
                          >
                            {msg.name}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase rounded border shrink-0 ${
                              SENDER_BADGE_STYLES[msg.sender_type] ||
                              SENDER_BADGE_STYLES.Reader
                            }`}
                          >
                            {msg.sender_type}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-neutral-400 shrink-0">
                          {new Date(msg.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      <h4 className="font-serif font-bold text-sm text-neutral-900 dark:text-neutral-100 truncate">
                        {msg.subject || "Letter to the Editor"}
                      </h4>

                      <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                        {msg.message}
                      </p>

                      <div className="flex items-center justify-between pt-1">
                        <span
                          className={`px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider rounded border ${
                            STATUS_STYLES[status] || STATUS_STYLES.read
                          }`}
                        >
                          {status}
                        </span>
                        {msg.internal_note && (
                          <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase text-neutral-400">
                            <StickyNote size={10} /> Note
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Editorial Reading & Action Desk */}
        <div
          className={`lg:col-span-7 lg:sticky lg:top-6 flex-col backdrop-blur-md bg-white/85 dark:bg-[#18181B]/80 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] ${
            selectedMessage ? "flex" : "hidden lg:flex"
          }`}
        >
          {selectedMessage ? (
            <div className="flex flex-col">
              {/* Desk Toolbar */}
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-neutral-900/50">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMessageId(null)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] bg-white dark:bg-neutral-800 border border-[#7A1324]/40"
                  >
                    <ArrowLeft size={13} />
                    BACK TO INBOX
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleReadStatus(selectedMessage)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-800 border border-transparent hover:border-[#E2E8F0] dark:hover:border-neutral-700 transition-all"
                    title={
                      selectedMessage.is_read ? "Mark as unread" : "Mark as read"
                    }
                  >
                    {selectedMessage.is_read ? (
                      <Mail size={15} />
                    ) : (
                      <MailOpen size={15} className="text-[#7A1324]" />
                    )}
                    <span className="hidden sm:inline">
                      {selectedMessage.is_read ? "Mark Unread" : "Mark Read"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-800 border border-transparent hover:border-[#E2E8F0] dark:hover:border-neutral-700 transition-all"
                    title="Print letter"
                  >
                    <Printer size={15} />
                    <span className="hidden sm:inline">Print</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          ids: [selectedMessage.id],
                          label: `letter from ${selectedMessage.name}`,
                        })
                      }
                      disabled={deleting === selectedMessage.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 border border-transparent hover:border-red-200 dark:hover:border-red-900/50 transition-all disabled:opacity-50"
                    >
                      {deleting === selectedMessage.id ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Trash2 size={15} />
                      )}
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Reading Content */}
              <div className="p-6 sm:p-8 space-y-6">
                {/* Sender Verification Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50/80 dark:bg-neutral-900/60 border border-[#E2E8F0] dark:border-neutral-800">
                  <div>
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                      SENDER IDENTITY
                    </span>
                    <p className="font-serif font-bold text-lg text-neutral-900 dark:text-white">
                      {selectedMessage.name}
                    </p>
                    <a
                      href={`mailto:${selectedMessage.email}`}
                      className="inline-flex items-center gap-1.5 text-xs text-[#7A1324] dark:text-rose-400 hover:underline mt-0.5"
                    >
                      <AtSign size={12} />
                      {selectedMessage.email}
                    </a>
                  </div>

                  <div className="sm:text-right flex flex-col sm:items-end justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                        <Clock size={11} /> RECEIVED
                      </span>
                      <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
                        {new Date(selectedMessage.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={selectedMessage.sender_type}
                        onChange={(e) =>
                          handleSenderTypeChange(selectedMessage, e.target.value)
                        }
                        aria-label="Verify sender affiliation"
                        className="px-2 py-1 text-[10px] font-mono font-bold uppercase rounded border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
                      >
                        {SENDER_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t.toUpperCase()}
                          </option>
                        ))}
                      </select>

                      <span
                        className={`px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider rounded border ${
                          STATUS_STYLES[resolveLetterStatus(selectedMessage)] ||
                          STATUS_STYLES.read
                        }`}
                      >
                        {resolveLetterStatus(selectedMessage)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Warm Paper Letter Body */}
                <div className="bg-[#FAF9F6] dark:bg-neutral-900/80 border border-[#E2E8F0] dark:border-neutral-800 rounded-xl p-6 sm:p-8 space-y-4">
                  <div className="border-b border-[#E2E8F0] dark:border-neutral-800 pb-3">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400">
                      CORRESPONDENCE SUBJECT
                    </span>
                    <h2 className="font-serif font-bold text-2xl text-neutral-900 dark:text-white mt-1 leading-snug">
                      {selectedMessage.subject || "Letter to the Editor"}
                    </h2>
                  </div>

                  <div className="text-neutral-800 dark:text-neutral-200 text-base leading-relaxed whitespace-pre-wrap font-sans">
                    {selectedMessage.message}
                  </div>
                </div>

                {/* Editorial Action Bar */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1 no-print">
                  <button
                    type="button"
                    onClick={() =>
                      handleStatusChange(
                        selectedMessage,
                        "selected",
                        "Approved for Letters Column."
                      )
                    }
                    disabled={savingAction === "selected"}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-amber-600 hover:bg-amber-700 text-white transition-colors disabled:opacity-50"
                  >
                    <Award size={14} />
                    APPROVE FOR LETTERS COLUMN
                  </button>

                  {canPromote && (
                    <button
                      type="button"
                      onClick={handlePromoteToDraft}
                      disabled={promoting}
                      className={ADMIN_PRIMARY_BTN_CLASS}
                    >
                      {promoting ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <FilePlus2 size={14} />
                      )}
                      PROMOTE TO OPINION DRAFT
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleStatusChange(
                        selectedMessage,
                        "replied",
                        "Letter marked as replied."
                      )
                    }
                    disabled={savingAction === "replied"}
                    className={ADMIN_SECONDARY_BTN_CLASS}
                  >
                    <CheckCircle2 size={14} />
                    MARK REPLIED
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleStatusChange(
                        selectedMessage,
                        "archived",
                        "Letter archived."
                      )
                    }
                    disabled={savingAction === "archived"}
                    className={ADMIN_SECONDARY_BTN_CLASS}
                  >
                    <Archive size={14} />
                    ARCHIVE
                  </button>
                </div>

                {/* Collapsible Official Reply & Internal Note Composer */}
                <div className="border border-[#E2E8F0] dark:border-neutral-800 rounded-xl overflow-hidden no-print">
                  <button
                    type="button"
                    onClick={() => setComposerOpen((v) => !v)}
                    className="w-full px-4 py-3 bg-slate-50/80 dark:bg-neutral-900/60 flex items-center justify-between text-left"
                  >
                    <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                      <MessageSquareText size={14} className="text-[#7A1324]" />
                      OFFICIAL REPLY & INTERNAL EDITORIAL NOTES
                    </span>
                    {composerOpen ? (
                      <ChevronUp size={16} className="text-neutral-400" />
                    ) : (
                      <ChevronDown size={16} className="text-neutral-400" />
                    )}
                  </button>

                  {composerOpen && (
                    <div className="p-4 sm:p-5 space-y-5 bg-white/60 dark:bg-neutral-900/30">
                      {/* Official Reply */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                            OFFICIAL NEWSROOM REPLY
                          </label>
                          <a
                            href={`mailto:${selectedMessage.email}?subject=${encodeURIComponent(
                              `Re: ${selectedMessage.subject || "Your Letter to The Binary Bulletin"}`
                            )}&body=${encodeURIComponent(replyDraft)}`}
                            className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 hover:underline"
                          >
                            OPEN IN EMAIL CLIENT →
                          </a>
                        </div>
                        <textarea
                          rows={3}
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          placeholder="Write an official response to the sender..."
                          className="w-full p-3 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1324]"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSaveReply}
                            disabled={savingAction === "reply"}
                            className={ADMIN_PRIMARY_BTN_CLASS}
                          >
                            {savingAction === "reply" ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Send size={13} />
                            )}
                            SAVE & MARK REPLIED
                          </button>
                        </div>
                      </div>

                      {/* Internal Editorial Note */}
                      <div className="space-y-2 pt-4 border-t border-[#E2E8F0] dark:border-neutral-800">
                        <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          INTERNAL EDITORIAL NOTE (STAFF ONLY)
                        </label>
                        <textarea
                          rows={2}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Add verification notes, fact-check remarks, or print issue target..."
                          className="w-full p-3 text-sm bg-amber-50/40 dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#7A1324]"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSaveNote}
                            disabled={savingAction === "note"}
                            className={ADMIN_SECONDARY_BTN_CLASS}
                          >
                            {savingAction === "note" ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <StickyNote size={13} />
                            )}
                            SAVE INTERNAL NOTE
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="min-h-[480px] flex flex-col items-center justify-center p-12 text-center">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-neutral-800/80 border border-[#E2E8F0] dark:border-neutral-700 flex items-center justify-center mb-4 text-neutral-400">
                <Sparkles size={28} strokeWidth={1.5} />
              </div>
              <h3 className="font-serif font-bold text-xl text-neutral-900 dark:text-white">
                Editorial Reading Desk
              </h3>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-sm mt-1.5">
                Select a submission from the correspondence queue to verify the sender, record an official reply, or promote it to an Opinion draft.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Floating Dark Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-3 rounded-2xl bg-[#18181B]/95 text-white border border-white/15 shadow-2xl backdrop-blur-md flex flex-wrap items-center gap-3 animate-in fade-in slide-in-from-bottom-4">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider px-2 text-rose-300">
            {selectedIds.length} SELECTED
          </span>
          <div className="h-4 w-px bg-white/15" />
          <button
            type="button"
            onClick={() => handleBulkStatus("replied", "marked as replied")}
            disabled={Boolean(savingAction)}
            className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 transition-colors"
          >
            MARK REPLIED
          </button>
          <button
            type="button"
            onClick={() => handleBulkStatus("archived", "archived")}
            disabled={Boolean(savingAction)}
            className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 transition-colors"
          >
            ARCHIVE SELECTED
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() =>
                setDeleteTarget({
                  ids: selectedIds,
                  label: `${selectedIds.length} selected reader letter(s)`,
                })
              }
              className="px-3 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              DELETE SELECTED
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="p-1.5 text-neutral-400 hover:text-white"
            title="Clear selection"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* + Log Manual Letter Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-neutral-800 flex items-center justify-between">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400">
                  PHYSICAL / EMAIL SUBMISSION
                </p>
                <h3 className="font-serif font-bold text-xl text-neutral-900 dark:text-white">
                  Log Manual Reader Letter
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleLogManualLetter} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    SENDER NAME *
                  </label>
                  <input
                    type="text"
                    required
                    value={manualForm.name}
                    onChange={(e) =>
                      setManualForm((f) => ({ ...f, name: e.target.value }))
                    }
                    placeholder="e.g. Maria Clara Santos"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    EMAIL ADDRESS
                  </label>
                  <input
                    type="email"
                    value={manualForm.email}
                    onChange={(e) =>
                      setManualForm((f) => ({ ...f, email: e.target.value }))
                    }
                    placeholder="sender@campus.edu.ph"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    AFFILIATION
                  </label>
                  <select
                    value={manualForm.sender_type}
                    onChange={(e) =>
                      setManualForm((f) => ({
                        ...f,
                        sender_type: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  >
                    {SENDER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    INITIAL STATUS
                  </label>
                  <select
                    value={manualForm.status}
                    onChange={(e) =>
                      setManualForm((f) => ({ ...f, status: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                  >
                    <option value="unread">Unread / Pending</option>
                    <option value="selected">Selected for Print / Web</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  SUBJECT / HEADLINE
                </label>
                <input
                  type="text"
                  value={manualForm.subject}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, subject: e.target.value }))
                  }
                  placeholder="e.g. On Campus Wi-Fi Modernization"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  LETTER BODY *
                </label>
                <textarea
                  rows={4}
                  required
                  value={manualForm.message}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, message: e.target.value }))
                  }
                  placeholder="Paste or transcribe the full reader letter..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-[#E2E8F0] dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-none focus:border-[#7A1324]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={submittingManual}
                  className={ADMIN_PRIMARY_BTN_CLASS}
                >
                  {submittingManual ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Plus size={14} />
                  )}
                  SAVE LETTER
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-serif font-bold text-lg text-neutral-900 dark:text-white">
                  Purge Reader Correspondence?
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                  You are about to permanently delete{" "}
                  <strong className="text-neutral-900 dark:text-white">
                    {deleteTarget.label}
                  </strong>
                  . This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={() => executeDelete(deleteTarget.ids)}
                disabled={Boolean(deleting)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                {deleting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                CONFIRM DELETE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
