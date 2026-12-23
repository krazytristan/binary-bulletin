import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Search, X, Menu, Calendar, Bell, FileText, Loader2, Shield, Sun, Moon } from "lucide-react";
import { supabase } from "../lib/supabase";

const navLinks = [
  { name: "Home", path: "/" },
  { name: "News", path: "/news" },
  { name: "The Binary", path: "/thebinar" },
  { name: "Gallery", path: "/gallery" },
  { name: "Events", path: "/events" },
  { name: "Announcements", path: "/announcements" },
  { name: "About", path: "/about" },
  { name: "Contact", path: "/contact" },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [navVisible, setNavVisible] = useState(true);
  const [darkMode, setDarkMode] = useState(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  );

  const toggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
    }
    try {
      localStorage.setItem("bb_theme", next ? "dark" : "light");
    } catch (e) {}
  };

  const todayLabel = new Date().toLocaleDateString("en-US", {
    timeZone: "Asia/Manila",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const searchRef = useRef(null);
  const mobileInputRef = useRef(null);
  const lastScrollY = useRef(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => {
      const currentY = window.scrollY;
      if (menuOpen || mobileSearchOpen || showResults) {
        setNavVisible(true);
        lastScrollY.current = currentY;
        return;
      }
      if (currentY <= 60) {
        setNavVisible(true);
      } else if (currentY > lastScrollY.current + 8) {
        setNavVisible(false);
      } else if (currentY < lastScrollY.current - 8) {
        setNavVisible(true);
      }
      lastScrollY.current = currentY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [menuOpen, mobileSearchOpen, showResults]);

  useEffect(() => {
    setMenuOpen(false);
    setMobileSearchOpen(false);
    setShowResults(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowResults(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowResults(false);
        setMenuOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const performSearch = useCallback(async (query) => {
    setIsSearching(true);
    setShowResults(true);
    try {
      const safeQ = query.replace(/[%_]/g, "");
      const [news, events, announcements] = await Promise.all([
        supabase
          .from("articles")
          .select("id, title, category, author_name, slug, status")
          .or(`title.ilike.%${safeQ}%,category.ilike.%${safeQ}%,author_name.ilike.%${safeQ}%`)
          .limit(8),
        supabase.from("events").select("id, title").ilike("title", `%${safeQ}%`).limit(3),
        supabase.from("announcements").select("id, title").ilike("title", `%${safeQ}%`).limit(3),
      ]);

      const publishedNews = (news.data || []).filter(
        (i) => !i.status || i.status === "published"
      );

      const combined = [
        ...publishedNews.slice(0, 5).map((i) => ({
          ...i,
          subtitle: `${i.category || "News"}${i.author_name ? ` • ${i.author_name}` : ""}`,
          icon: <FileText size={14} />,
          link: `/article/${i.slug || i.id}`,
        })),
        ...(events.data || []).map((i) => ({
          ...i,
          subtitle: "Campus Event",
          icon: <Calendar size={14} />,
          link: `/events?id=${i.id}`,
        })),
        ...(announcements.data || []).map((i) => ({
          ...i,
          subtitle: "Official Notice",
          icon: <Bell size={14} />,
          link: `/announcements?id=${i.id}`,
        })),
      ];
      setResults(combined);
    } catch (err) {
      console.error("Search error:", err);
    } finally {
      setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const delayDebounceFn = setTimeout(() => {
      if (trimmed.length > 1) {
        performSearch(trimmed);
      } else {
        setResults([]);
        setShowResults(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, performSearch]);

  const handleNavigate = (path) => {
    setShowResults(false);
    setSearchQuery("");
    setMenuOpen(false);
    setMobileSearchOpen(false);
    navigate(path);
  };

  return (
    <header
      className={`sticky top-0 z-50 bg-[#FAF9F6]/90 dark:bg-[#121212]/90 backdrop-blur-xl text-[#1A1A1A] dark:text-[#EAEAEA] font-sans transition-transform duration-300 ease-in-out border-b border-[#E5E2DC]/80 dark:border-[#2A2A2A] ${
        navVisible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      {/* 1. CLEAN UTILITY STRIP */}
      <div className="border-b border-[#E5E2DC]/70 dark:border-[#2A2A2A]/80 bg-[#FAF9F6]/70 dark:bg-[#121212]/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-2.5 py-0.5 rounded-full bg-[#7A1324] text-white font-mono text-[9px] font-bold uppercase tracking-widest shrink-0">
              VOL. XII &bull; ISSUE 04
            </span>
            <span className="font-mono text-[10px] sm:text-xs uppercase tracking-wider text-[#55524C] dark:text-[#A3A3A3] truncate">
              PH &bull; {todayLabel}
            </span>
            <span className="hidden md:inline text-[#E5E2DC] dark:text-[#2A2A2A]">|</span>
            <span className="hidden md:inline font-mono text-[10px] uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
              AMA Computer College Lipa Campus
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0" ref={searchRef}>
            {/* DESKTOP & TABLET SEARCH */}
            <div className="hidden sm:block relative w-48 md:w-60">
              <div className="relative group">
                <input
                  type="text"
                  aria-label="Search by keyword, section, or author"
                  placeholder="Search archives..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchQuery.trim().length > 1 && setShowResults(true)}
                  className="w-full rounded-lg bg-white/90 dark:bg-[#18181B]/90 border border-[#E5E2DC] dark:border-[#2A2A2A] py-1.5 pl-3 pr-8 text-xs font-sans text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] dark:placeholder:text-[#737373] outline-none focus:border-[#7A1324] transition-colors"
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] pointer-events-none">
                  {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                </div>
              </div>

              {showResults && searchQuery.trim().length > 1 && (
                <div className="absolute top-full mt-2 right-0 w-72 md:w-80 rounded-xl bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-xl border border-[#E5E2DC] dark:border-[#2A2A2A] shadow-xl overflow-hidden z-50">
                  <div className="max-h-[340px] overflow-y-auto p-2 custom-scrollbar">
                    {results.length > 0 ? (
                      results.map((res, index) => (
                        <button
                          key={`${res.subtitle}-${res.id || index}`}
                          type="button"
                          onClick={() => handleNavigate(res.link)}
                          className="w-full flex items-start gap-3 p-3 hover:bg-[#FAF9F6] dark:hover:bg-[#262626] transition-colors border-b border-[#E5E2DC] dark:border-[#2A2A2A] last:border-0 text-left group"
                        >
                          <div className="text-[#76726B] group-hover:text-[#7A1424] transition-colors mt-0.5 shrink-0">
                            {res.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-serif font-bold text-[#1A1A1A] dark:text-[#EAEAEA] line-clamp-2 leading-snug">
                              {res.title}
                            </p>
                            <p className="text-[10px] font-mono text-[#7A1424] dark:text-[#E06C75] uppercase tracking-wider mt-1">
                              {res.subtitle}
                            </p>
                          </div>
                        </button>
                      ))
                    ) : (
                      !isSearching && (
                        <div className="text-center py-6 px-3">
                          <p className="text-xs font-serif italic text-[#76726B] dark:text-[#A3A3A3]">
                            No articles, authors, or events matched "{searchQuery}".
                          </p>
                        </div>
                      )
                    )}
                    <Link
                      to={`/news?q=${encodeURIComponent(searchQuery.trim())}`}
                      onClick={() => {
                        setShowResults(false);
                        setSearchQuery("");
                      }}
                      className="block text-center py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:bg-[#FAF9F6] dark:hover:bg-[#262626] border-t border-[#E5E2DC] dark:border-[#2A2A2A]"
                    >
                      Search Full Digital Archives &rarr;
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* DARK MODE TOGGLE */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={darkMode ? "Light Paper Mode" : "Dark Obsidian Mode"}
              className="min-w-[36px] min-h-[36px] px-2 rounded-lg flex items-center justify-center border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/90 dark:bg-[#18181B]/90 text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] transition-colors"
            >
              {darkMode ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            {/* NEWSROOM SIGN IN */}
            <Link
              to="/admin"
              title="Editorial Desk Login"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap min-h-[36px]"
            >
              <Shield size={12} />
              <span className="hidden lg:inline">Newsroom</span>
            </Link>

            {/* MOBILE SEARCH TOGGLE */}
            <button
              type="button"
              aria-label={mobileSearchOpen ? "Close search" : "Search archives"}
              aria-expanded={mobileSearchOpen}
              onClick={() => {
                const next = !mobileSearchOpen;
                setMobileSearchOpen(next);
                setMenuOpen(false);
                if (next) setTimeout(() => mobileInputRef.current?.focus(), 60);
              }}
              className="sm:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424] transition-colors"
            >
              {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
            </button>

            {/* MOBILE MENU BUTTON */}
            <button
              type="button"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              className="xl:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424] transition-colors"
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setMobileSearchOpen(false);
              }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {/* 2. CENTERED EDITORIAL MASTHEAD */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4 flex items-center justify-center">
        <Link to="/" className="flex items-center gap-3 group text-center">
          <img
            src="/binary-logo.png"
            alt="The Binary Bulletin logo"
            className="h-9 w-9 sm:h-11 sm:w-11 object-contain bg-white rounded-full p-0.5 border border-[#E5E2DC] dark:border-[#2A2A2A] shrink-0"
          />
          <div className="leading-none">
            <span className="block font-serif font-black text-xl sm:text-3xl lg:text-4xl tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] transition-colors">
              The Binary Bulletin
            </span>
            <span className="hidden sm:block font-mono text-[10px] uppercase tracking-[0.22em] text-[#76726B] dark:text-[#A3A3A3] mt-1">
              Official Student Publication &bull; Independent Campus Journalism
            </span>
          </div>
        </Link>
      </div>

      {/* 3. STICKY CATEGORY NAVIGATION BAR SEPARATED BY 1PX HAIRLINE RULES */}
      <nav aria-label="Primary Navigation" className="hidden xl:block border-y border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6] dark:bg-[#121212]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-center gap-7 font-mono text-xs uppercase tracking-wider">
          {navLinks.map((link) => {
            const isActive =
              link.path === "/"
                ? location.pathname === "/"
                : location.pathname.startsWith(link.path);
            return (
              <Link key={link.path} to={link.path} className="relative group py-2.5 whitespace-nowrap">
                <span
                  className={`transition-colors ${
                    isActive
                      ? "text-[#7A1424] dark:text-[#E06C75] font-bold"
                      : "text-[#4A4742] dark:text-[#B5B5B5] hover:text-[#7A1424] dark:hover:text-[#EAEAEA]"
                  }`}
                >
                  {link.name}
                </span>
                <span
                  className={`absolute left-0 bottom-0 h-[2px] bg-[#7A1324] dark:bg-[#E06C75] transition-transform duration-300 origin-left ${
                    isActive ? "w-full scale-x-100" : "w-full scale-x-0 group-hover:scale-x-100"
                  }`}
                />
              </Link>
            );
          })}
        </div>
      </nav>

      {/* MOBILE EXPANDABLE SEARCH BAR (<640px) */}
      {mobileSearchOpen && (
        <div className="sm:hidden px-3 pb-3 pt-2 border-y border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6] dark:bg-[#1E1E1E]">
          <div className="relative">
            <input
              ref={mobileInputRef}
              type="text"
              aria-label="Search publication archives"
              placeholder="Search articles, authors, sections..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] bg-white dark:bg-[#121212] border border-[#E5E2DC] dark:border-[#2A2A2A] py-2.5 pl-3.5 pr-10 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] outline-none focus:border-[#7A1424]"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[#76726B] pointer-events-none">
              {isSearching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            </div>
          </div>

          {showResults && searchQuery.trim().length > 1 && (
            <div className="mt-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] max-h-[60vh] overflow-y-auto divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
              {results.length > 0 ? (
                results.map((res, index) => (
                  <button
                    key={`mobile-${res.subtitle}-${res.id || index}`}
                    type="button"
                    onClick={() => handleNavigate(res.link)}
                    className="w-full flex items-start gap-3 p-3.5 hover:bg-[#FAF9F6] dark:hover:bg-[#262626] text-left min-h-[44px]"
                  >
                    <div className="text-[#76726B] mt-0.5 shrink-0">{res.icon}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-serif font-bold text-[#1A1A1A] dark:text-[#EAEAEA] line-clamp-2 leading-snug">
                        {res.title}
                      </p>
                      <p className="text-[10px] font-mono text-[#7A1424] dark:text-[#E06C75] uppercase tracking-wider mt-1">
                        {res.subtitle}
                      </p>
                    </div>
                  </button>
                ))
              ) : (
                !isSearching && (
                  <p className="text-center py-5 px-3 text-xs font-serif italic text-[#76726B]">
                    No articles, authors, or events matched "{searchQuery}".
                  </p>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* MOBILE & TABLET DRAWER */}
      <div
        className={`xl:hidden overflow-hidden transition-[max-height,opacity] duration-300 ease-in-out ${
          menuOpen
            ? "max-h-[85vh] opacity-100 border-y border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6] dark:bg-[#121212] overflow-y-auto"
            : "max-h-0 opacity-0 bg-[#FAF9F6] dark:bg-[#121212] pointer-events-none"
        }`}
      >
        <div className="px-3 sm:px-6 py-2 divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
          {navLinks.map((link) => {
            const isActive =
              link.path === "/"
                ? location.pathname === "/"
                : location.pathname.startsWith(link.path);
            return (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center justify-between min-h-[46px] px-3 font-mono text-xs uppercase tracking-wider transition-colors ${
                  isActive
                    ? "text-[#7A1424] dark:text-[#E06C75] font-bold bg-[#F2EFE9] dark:bg-[#1E1E1E]"
                    : "text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424]"
                }`}
              >
                <span>{link.name}</span>
                {isActive && <span className="w-2 h-2 bg-[#7A1424] rounded-full" />}
              </Link>
            );
          })}
          <Link
            to="/corrections"
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-between min-h-[46px] px-3 font-mono text-xs uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424] transition-colors"
          >
            <span>Corrections Desk</span>
          </Link>
          <div className="py-3 px-3">
            <Link
              to="/admin"
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-center gap-2 min-h-[44px] w-full bg-[#7A1424] text-white font-mono font-bold text-xs uppercase tracking-wider hover:bg-[#A52A36] transition-colors"
            >
              <Shield size={14} /> Editorial Desk Sign In
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
