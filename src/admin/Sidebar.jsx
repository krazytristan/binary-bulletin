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
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  ExternalLink,
} from "lucide-react";
import { hasPermission, getRoleBadgeLabel } from "../utils/rbac";

export default function Sidebar({
  setSidebarOpen,
  collapsed = false,
  setCollapsed,
  profile,
  user,
  role = "Staff Writer",
  darkMode = false,
  toggleDarkMode,
  badgeCounts = {},
}) {
  const groups = [
    {
      title: "Editorial",
      items: [
        {
          name: "Dashboard",
          path: "/admin-panel/dashboard",
          icon: <LayoutDashboard size={18} />,
          perm: "viewDashboard",
        },
        {
          name: "Articles",
          path: "/admin-panel/articles",
          icon: <FileText size={18} />,
          perm: "viewDashboard",
        },
        {
          name: "Assignments",
          path: "/admin-panel/assignments",
          icon: <ClipboardList size={18} />,
          perm: "viewDashboard",
        },
        {
          name: "Review Center",
          path: "/admin-panel/review-center",
          icon: <CheckSquare size={18} />,
          perm: "reviewArticles",
          badge: badgeCounts.reviewCenter || 0,
        },
        {
          name: "Calendar",
          path: "/admin-panel/calendar",
          icon: <CalendarDays size={18} />,
          perm: "viewDashboard",
        },
        {
          name: "Announcements",
          path: "/admin-panel/announcements",
          icon: <Bell size={18} />,
          perm: "viewDashboard",
        },
        {
          name: "Events",
          path: "/admin-panel/events",
          icon: <Calendar size={18} />,
          perm: "viewDashboard",
        },
      ],
    },
    {
      title: "Media & Issues",
      items: [
        {
          name: "Media Library",
          path: "/admin-panel/media",
          icon: <FolderOpen size={18} />,
          perm: "manageMedia",
        },
        {
          name: "Gallery",
          path: "/admin-panel/admingallery",
          icon: <ImageIcon size={18} />,
          perm: "manageMedia",
        },
        {
          name: "The Binary & Video",
          path: "/admin-panel/adminthebinar",
          icon: <Video size={18} />,
          perm: "manageMedia",
        },
        {
          name: "Sections",
          path: "/admin-panel/categories",
          icon: <FolderKanban size={18} />,
          perm: "manageCategories",
        },
        {
          name: "Homepage CMS",
          path: "/admin-panel/homepage",
          icon: <LayoutTemplate size={18} />,
          perm: "manageHomepage",
        },
      ],
    },
    {
      title: "Engagement & Standards",
      items: [
        {
          name: "Corrections",
          path: "/admin-panel/corrections",
          icon: <AlertOctagon size={18} />,
          perm: "manageCorrections",
        },
        {
          name: "Comments",
          path: "/admin-panel/comments",
          icon: <MessageCircle size={18} />,
          perm: "moderateComments",
        },
        {
          name: "Reader Letters",
          path: "/admin-panel/messages",
          icon: <MessageSquare size={18} />,
          perm: "reviewArticles",
          badge: badgeCounts.messages || 0,
        },
        {
          name: "Analytics",
          path: "/admin-panel/analytics",
          icon: <BarChart3 size={18} />,
          perm: "viewAnalytics",
        },
        {
          name: "Activity Logs",
          path: "/admin-panel/activity",
          icon: <Activity size={18} />,
          perm: "viewActivityLogs",
        },
      ],
    },
    {
      title: "System",
      items: [
        {
          name: "Editorial Board",
          path: "/admin-panel/editorial-board",
          icon: <Award size={18} />,
          perm: "manageBoard",
        },
        {
          name: "Staff / Users",
          path: "/admin-panel/users",
          icon: <Users size={18} />,
          perm: "manageUsers",
        },
        {
          name: "Settings",
          path: "/admin-panel/settings",
          icon: <Shield size={18} />,
          perm: "viewDashboard",
        },
      ],
    },
  ];

  const displayName = profile?.full_name || user?.email || "Editorial Staff";

  return (
    <div className="w-full h-full bg-white dark:bg-[#18181B] flex flex-col border-r border-neutral-200 dark:border-neutral-800 font-sans">
      {/* BRANDING SECTION */}
      <div className={`px-3.5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center ${collapsed ? "justify-center" : "justify-between"} gap-2 shrink-0`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/binary-logo.png"
            alt="The Binary Bulletin"
            className="h-8 w-8 object-contain rounded-lg border border-neutral-200 dark:border-neutral-700 p-0.5 bg-white shrink-0"
          />
          {!collapsed && (
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 tracking-tight leading-none truncate">
                Binary Newsroom
              </h2>
              <p className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mt-1 truncate">
                CMS Workspace
              </p>
            </div>
          )}
        </div>

        {setCollapsed && (
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((prev) => !prev)}
            className="hidden md:flex w-7 h-7 items-center justify-center rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition shrink-0"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        )}

        <button
          type="button"
          aria-label="Close navigation drawer"
          onClick={() => setSidebarOpen?.(false)}
          className="md:hidden min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition shrink-0"
        >
          <X size={18} />
        </button>
      </div>

      {/* NAVIGATION LINKS */}
      <nav className="flex-1 overflow-y-auto custom-scrollbar py-3 px-2.5 space-y-5">
        {groups.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(role, item.perm));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              {!collapsed && (
                <p className="font-mono text-[10px] font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider px-2.5 mb-1.5">
                  {group.title}
                </p>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((link) => (
                  <NavLink
                    key={link.path}
                    to={link.path}
                    title={collapsed ? link.name : undefined}
                    onClick={() => setSidebarOpen?.(false)}
                    className={({ isActive }) =>
                      `flex items-center ${collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"} min-h-[38px] py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isActive
                          ? "bg-[#7A1324] text-white font-semibold"
                          : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 hover:text-neutral-900 dark:hover:text-neutral-100"
                      }`
                    }
                  >
                    <span className="shrink-0">{link.icon}</span>
                    {!collapsed && <span className="truncate flex-1">{link.name}</span>}
                    {!collapsed && link.badge > 0 && (
                      <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 border border-[#E2E8F0] dark:border-[#27272A]">
                        {link.badge}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* COMPACT USER PROFILE FOOTER + VIEW LIVE SITE + DARK MODE */}
      <div className="p-2.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417] space-y-2 shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2.5 px-1.5 py-1">
            <div className="w-7 h-7 rounded-full bg-[#7A1324] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate leading-tight">
                {displayName}
              </p>
              <span className="inline-block mt-1 font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#7A1324]/10 text-[#7A1324] dark:bg-[#7A1324]/25 dark:text-[#E06C75] border border-[#7A1324]/25 truncate max-w-full">
                {getRoleBadgeLabel(role)}
              </span>
            </div>
          </div>
        )}

        <div className={`flex items-center ${collapsed ? "flex-col gap-1.5" : "gap-1.5"}`}>
          <NavLink
            to="/"
            title="View Live Site"
            className={`flex items-center justify-center gap-1.5 ${collapsed ? "w-9 h-9" : "flex-1 py-1.5 px-2.5"} rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181B] text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:border-[#7A1324] hover:text-[#7A1324] dark:hover:text-white transition-colors`}
          >
            {collapsed ? <ExternalLink size={14} /> : (
              <>
                <ArrowLeft size={13} />
                <span>View Live Site</span>
              </>
            )}
          </NavLink>

          {toggleDarkMode && (
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="w-9 h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181B] text-neutral-600 dark:text-neutral-300 hover:border-[#7A1324] flex items-center justify-center transition-colors shrink-0"
            >
              {darkMode ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
