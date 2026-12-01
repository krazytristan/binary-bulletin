import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission } from "../../utils/rbac";
import { logActivity } from "../../utils/cmsService";
import { 
  Mail, 
  MailOpen, 
  Trash2, 
  User, 
  Clock, 
  Loader2, 
  Inbox,
  Printer,
  AtSign
} from "lucide-react";

export default function Messages() {
  const { user, profile, role = "Staff Writer" } = useOutletContext() || {};
  const canDelete = hasPermission(role, "moderateComments");

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [deleting, setDeleting] = useState(null);

  useEffect(() => {
    fetchMessages();

    const channel = supabase
      .channel('messages-inbox')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        fetchMessages();
      })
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
      if (selectedMessage) {
        const updated = data.find(m => m.id === selectedMessage.id);
        if (updated) setSelectedMessage(updated);
      }
    }
    setLoading(false);
  };

  const handleSelectMessage = async (msg) => {
    setSelectedMessage(msg);
    
    if (!msg.is_read) {
      const { error } = await supabase
        .from("messages")
        .update({ is_read: true })
        .eq("id", msg.id);

      if (!error) {
        setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, is_read: true } : m));
      }
    }
  };

  const toggleReadStatus = async (id, currentStatus) => {
    const { error } = await supabase
      .from("messages")
      .update({ is_read: !currentStatus })
      .eq("id", id);

    if (!error) {
      setMessages(prev => prev.map(m => m.id === id ? { ...m, is_read: !currentStatus } : m));
      if (selectedMessage?.id === id) {
        setSelectedMessage(prev => ({ ...prev, is_read: !currentStatus }));
      }
    }
  };

  const deleteMessage = async (id) => {
    if (!canDelete) return alert("Your role does not permit deleting reader messages.");
    if (!window.confirm("Purge this transmission from the database?")) return;
    
    setDeleting(id);
    const { data, error } = await supabase.from("messages").delete().eq("id", id).select();
    
    if (error) {
      alert("Error deleting message: " + error.message);
    } else if (data && data.length === 0) {
      alert("Permission Denied: The database refused to delete the message. Please check the Row Level Security (RLS) DELETE policies for the 'messages' table in your Supabase dashboard to ensure authenticated users have delete access.");
    } else {
      await logActivity({
        action: `Deleted inbox message #${id}`,
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "message",
        entityId: id,
      });
      setMessages(prev => prev.filter(m => m.id !== id));
      if (selectedMessage?.id === id) setSelectedMessage(null);
    }
    setDeleting(null);
  };

  return (
    <div className="bg-gray-50 min-h-full">
      <div className="max-w-7xl mx-auto flex flex-col lg:h-[calc(100vh-128px)]">
        
        {/* Header Area */}
        <div className="flex flex-wrap justify-between items-end gap-3 mb-4 sm:mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2.5">
              <Inbox className="text-[#7A1424] shrink-0" /> Communications
            </h1>
            <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage and respond to inbound contact requests.</p>
          </div>
          <div className="bg-white border border-gray-200 px-3.5 py-2 rounded-none text-xs sm:text-sm font-semibold text-gray-700 shrink-0">
            <span className="text-[#7A1424]">{messages.filter(m => !m.is_read).length}</span> Unread
          </div>
        </div>

        {/* Main Interface Grid (Mobile Master-Detail Switch + Desktop Split) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 bg-white border border-gray-200 rounded-none overflow-hidden flex-1">
          
          {/* Message List Panel */}
          <div className={`lg:col-span-4 lg:border-r border-gray-100 flex-col bg-white ${selectedMessage ? "hidden lg:flex" : "flex"}`}>
            <div className="p-4 border-b border-gray-50 bg-gray-50/50 text-[11px] font-bold text-gray-400 uppercase tracking-widest">
              Recent Transmissions
            </div>
            
            <div className="overflow-y-auto flex-1 divide-y divide-gray-50">
              {loading ? (
                <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-[#7A1424]" /></div>
              ) : messages.length === 0 ? (
                <div className="p-10 text-center text-gray-400 text-sm italic">No records found.</div>
              ) : (
                messages.map((msg) => (
                  <button 
                    key={msg.id}
                    onClick={() => handleSelectMessage(msg)}
                    className={`w-full text-left p-5 transition-all flex gap-4 relative group ${
                      selectedMessage?.id === msg.id ? "bg-blue-50/40" : "hover:bg-gray-50"
                    }`}
                  >
                    {!msg.is_read && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#7A1424]" />
                    )}
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
                      msg.is_read ? "bg-gray-50 text-gray-400 border-gray-100" : "bg-blue-50 text-[#7A1424] border-red-100"
                    }`}>
                      <User size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start">
                        <p className={`text-sm truncate ${msg.is_read ? "text-gray-600" : "font-bold text-gray-900"}`}>
                          {msg.name}
                        </p>
                        <span className="text-[10px] text-gray-400 font-medium">
                          {new Date(msg.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 truncate mt-0.5">{msg.email}</p>
                      <p className="text-xs text-gray-500 line-clamp-1 mt-2 font-medium italic">
                        "{msg.message}"
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Message Detail Panel */}
          <div className={`lg:col-span-8 flex-col bg-white overflow-hidden ${selectedMessage ? "flex" : "hidden lg:flex"}`}>
            {selectedMessage ? (
              <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-2 duration-300">
                {/* Toolbar */}
                <div className="p-3 sm:p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/30 gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMessage(null)}
                      className="lg:hidden min-h-[38px] px-2.5 inline-flex items-center gap-1 text-xs font-bold text-[#7A1424] border border-blue-200 bg-blue-50"
                    >
                      &larr; Inbox
                    </button>
                    <button 
                      onClick={() => toggleReadStatus(selectedMessage.id, selectedMessage.is_read)}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-white border border-transparent hover:border-gray-200 rounded-none text-gray-500 transition-all active:scale-95"
                      title="Mark as unread"
                    >
                      {selectedMessage.is_read ? <Mail size={18} /> : <MailOpen size={18} className="text-[#7A1424]" />}
                    </button>
                    <button 
                      onClick={() => deleteMessage(selectedMessage.id)}
                      disabled={deleting === selectedMessage.id}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-red-50 border border-transparent rounded-none text-gray-500 hover:text-red-600 transition-all disabled:opacity-50"
                    >
                      {deleting === selectedMessage.id ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => window.print()} className="p-2 text-gray-400 hover:text-gray-600">
                      <Printer size={18} />
                    </button>
                  </div>
                </div>

                {/* Content */}
                <div className="p-8 md:p-12 overflow-y-auto flex-1">
                  <header className="mb-8 pb-8 border-b border-gray-50 flex flex-col md:flex-row justify-between gap-6">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                         <span className="px-2 py-0.5 bg-blue-50 text-[#7A1424] text-[10px] font-bold uppercase rounded">Reader Submission</span>
                      </div>
                      <h2 className="text-3xl font-bold text-gray-900 leading-tight">{selectedMessage.name}</h2>
                      <div className="flex items-center gap-2 text-[#7A1424] font-medium mt-1">
                        <AtSign size={14} />
                        <span className="text-sm underline underline-offset-4">{selectedMessage.email}</span>
                      </div>
                    </div>
                    
                    <div className="md:text-right">
                      <div className="inline-flex items-center gap-2 text-gray-400 text-xs font-bold uppercase tracking-wider mb-1">
                        <Clock size={12} /> Received
                      </div>
                      <p className="text-gray-900 font-semibold">{new Date(selectedMessage.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                      <p className="text-gray-500 text-xs">{new Date(selectedMessage.created_at).toLocaleDateString()}</p>
                    </div>
                  </header>

                  <div className="prose prose-blue max-w-none">
                    <div className="text-gray-700 leading-relaxed text-lg whitespace-pre-wrap bg-gray-50/50 p-6 rounded-none border border-gray-100">
                      {selectedMessage.message}
                    </div>
                  </div>

                  <div className="mt-12 flex gap-4 no-print">
                    <a 
                      href={`mailto:${selectedMessage.email}`}
                      className="bg-[#7A1424] text-white px-6 py-3 rounded-none font-bold hover:bg-gray-800 transition-all  shadow-red-100 active:scale-95 text-sm"
                    >
                      Reply to Sender
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-gray-50/20">
                <div className="w-20 h-20 bg-white  rounded-none flex items-center justify-center mb-4 border border-gray-100 text-gray-200">
                  <Mail size={40} strokeWidth={1.5} />
                </div>
                <h3 className="text-gray-900 font-bold text-lg">No message selected</h3>
                <p className="text-gray-400 max-w-xs text-sm mt-1">Select an item from the transmission log to view full details.</p>
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* Scrollbar Styling */}
      <style jsx>{`
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #e5e7eb; border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: #d1d5db; }
      `}</style>
    </div>
  );
}