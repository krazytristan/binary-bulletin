import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  Image as ImageIcon,
  Video,
  Calendar,
  CalendarDays,
  Bell,
  MessageSquare,
  MessageCircle,
  Shield,
  ArrowLeft,
  FolderKanban,
  FolderOpen,
  LayoutTemplate,
  BarChart3,
  Users,
  Activity,
  ClipboardList,
  CheckSquare,
  AlertOctagon,
  Award,
  X,
} from "lucide-react";
import { hasPermission } from "../utils/rbac";

export default function Sidebar({ setSidebarOpen, role = "Staff Writer" }) {
  const groups = [
    {
      title: "Newsroom",
      items: [
        {
          name: "Dashboard",
          path: "/admin-panel/dashboard",
          icon: <LayoutDashboard size={15} />,
          perm: "viewDashboard",
        },
        {
          name: "Articles & Workflow",
          path: "/admin-panel/articles",
          icon: <FileText size={15} />,
          perm: "viewDashboard",
        },
        {
          name: "Editorial Assignments",
          path: "/admin-panel/assignments",
          icon: <ClipboardList size={15} />,
          perm: "viewDashboard",
        },
        {
          name: "Editorial Review Center",
          path: "/admin-panel/review-center",
          icon: <CheckSquare size={15} />,
          perm: "reviewArticles",
        },
        {
          name: "Publication Calendar",
          path: "/admin-panel/calendar",
          icon: <CalendarDays size={15} />,
          perm: "viewDashboard",
        },
        {
          name: "Announcements",
          path: "/admin-panel/announcements",
          icon: <Bell size={15} />,
          perm: "createArticle",
        },
        {
          name: "Campus Events",
          path: "/admin-panel/events",
          icon: <Calendar size={15} />,
          perm: "createArticle",
        },
      ],
    },
    {
      title: "Content & Media",
      items: [
        {
          name: "Media Library",
          path: "/admin-panel/media",
          icon: <FolderOpen size={15} />,
          perm: "manageMedia",
        },
        {
          name: "Photo Gallery",
          path: "/admin-panel/admingallery",
          icon: <ImageIcon size={15} />,
          perm: "manageMedia",
        },
        {
          name: "The Binar & Video",
          path: "/admin-panel/adminthebinar",
          icon: <Video size={15} />,
          perm: "manageMedia",
        },
        {
          name: "Categories & Sections",
          path: "/admin-panel/categories",
          icon: <FolderKanban size={15} />,
          perm: "manageCategories",
        },
        {
          name: "Homepage & Content",
          path: "/admin-panel/homepage",
          icon: <LayoutTemplate size={15} />,
          perm: "manageHomepage",
        },
      ],
    },
    {
      title: "Engagement & Standards",
      items: [
        {
          name: "Corrections Desk",
          path: "/admin-panel/corrections",
          icon: <AlertOctagon size={15} />,
          perm: "manageCorrections",
        },
        {
          name: "Comment Moderation",
          path: "/admin-panel/comments",
          icon: <MessageCircle size={15} />,
          perm: "moderateComments",
        },
        {
          name: "Reader Letters",
          path: "/admin-panel/messages",
          icon: <MessageSquare size={15} />,
          perm: "reviewArticles",
        },
        {
          name: "Analytics & Reports",
          path: "/admin-panel/analytics",
          icon: <BarChart3 size={15} />,
          perm: "viewAnalytics",
        },
        {
          name: "Notifications & Logs",
          path: "/admin-panel/activity",
          icon: <Activity size={15} />,
          perm: "viewDashboard",
        },
      ],
    },
    {
      title: "Administration",
      items: [
        {
          name: "Editorial Board",
          path: "/admin-panel/editorial-board",
          icon: <Award size={15} />,
          perm: "manageBoard",
        },
        {
          name: "Users & Roles",
          path: "/admin-panel/users",
          icon: <Users size={15} />,
          perm: "manageUsers",
        },
        {
          name: "Settings & Backups",
          path: "/admin-panel/settings",
          icon: <Shield size={15} />,
          perm: "viewDashboard",
        },
      ],
    },
  ];

  return (
    <div className="w-full h-full bg-white/80 backdrop-blur-xl flex flex-col border-r border-[#20232A]/15 font-sans">
      {/* BRANDING SECTION */}
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-white/15 bg-[#7A1424]/95 backdrop-blur-xl text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/binary-logo.png"
            alt="The Binary Bulletin"
            className="h-9 w-9 object-contain rounded-full border border-white/40 p-0.5 bg-white shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-serif font-black text-white tracking-tight uppercase leading-none truncate">
              Newsroom CMS
            </h2>
            <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest mt-1 truncate">
              The Binary Bulletin
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close navigation drawer"
          onClick={() => setSidebarOpen?.(false)}
          className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition shrink-0"
        >
          <X size={20} />
        </button>
      </div>

      {/* NAVIGATION LINKS */}
      <nav className="flex-1 overflow-y-auto custom-scrollbar py-4 px-3.5 space-y-5">
        {groups.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(role, item.perm));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-3 mb-2">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((link) => (
                  <NavLink
                    key={link.path}
                    to={link.path}
                    onClick={() => setSidebarOpen?.(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 min-h-[40px] py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
                        isActive
                          ? "bg-[#7A1424] text-white shadow-md shadow-[#7A1424]/25"
                          : "text-[#20232A] hover:bg-[#7A1424]/10 hover:text-[#7A1424]"
                      }`
                    }
                  >
                    <span className="shrink-0">{link.icon}</span>
                    <span className="truncate">{link.name}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* FOOTER ACTION */}
      <div className="p-4 border-t-2 border-[#20232A] bg-[#F5F3EF]">
        <NavLink
          to="/"
          className="flex items-center justify-center gap-2.5 w-full py-2.5 border-2 border-[#20232A] bg-white text-[11px] font-bold uppercase tracking-widest text-[#20232A] hover:bg-[#7A1424] hover:border-[#7A1424] hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          View Live Publication
        </NavLink>
      </div>
    </div>
  );
}
