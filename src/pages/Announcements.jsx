import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import {
  Search,
  Maximize2,
  X,
  Bell,
  ArrowRight,
  Link2,
  Check,
  Printer,
  Download,
} from "lucide-react";
import {
  PUBLICATION,
  formatDate,
  cleanEditorialText,
  parseArticleBlocks,
} from "../utils/editorial";

const FILTER_TABS = [
  { id: "all", label: "All Notices" },
  { id: "urgent", label: "Urgent / Important" },
  { id: "academic", label: "Academic" },
  { id: "administrative", label: "Administrative" },
  { id: "student-affairs", label: "Student Affairs" },
];

function getNoticeMeta(item, isPinned) {
  const haystack = `${item?.priority || ""} ${item?.category || ""} ${item?.title || ""} ${item?.content || ""}`.toLowerCase();
  const isUrgent =
    Boolean(item?.is_urgent) ||
    item?.priority?.toLowerCase() === "urgent" ||
    /urgent|suspension|deadline|mandatory|emergency|advisory/.test(haystack);

  let categoryLabel = item?.category || "Campus Notice";
  if (!item?.category) {
    if (/academic|exam|enrollment|grade|class|semester|registrar/.test(haystack)) {
      categoryLabel = "Academic";
    } else if (/admin|office|memorandum|policy|tuition|schedule|holiday/.test(haystack)) {
      categoryLabel = "Administrative";
    } else if (/student|org|council|scholarship|wellness|club|dorm/.test(haystack)) {
      categoryLabel = "Student Affairs";
    }
  }

  const memoNumber =
    item?.memo_number ||
    `MEMO-${String(item?.id || "000").slice(0, 6).toUpperCase()}`;

  return {
    isUrgent: isUrgent || isPinned,
    categoryLabel,
    memoNumber,
    issuingOffice: item?.issuing_office || PUBLICATION.institution,
  };
}

export default function Announcements() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [viewerImage, setViewerImage] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    document.title = `Official Announcements | ${PUBLICATION.name}`;
    fetchAnnouncements();
  }, []);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setViewerImage(null);
        setSelectedItem(null);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  useEffect(() => {
    setCopiedLink(false);
  }, [selectedItem]);

  const fetchAnnouncements = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("announcements")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) {
      setAnnouncements(data);
    }
    setLoading(false);
  };

  // Support deep linking via ?id= from Home or Navbar search
  useEffect(() => {
    const targetId = searchParams.get("id");
    if (targetId && announcements.length > 0) {
      const match = announcements.find((a) => String(a.id) === String(targetId));
      if (match) {
        setSelectedItem(match);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, announcements, setSearchParams]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return announcements.filter((a) => {
      const matchesSearch =
        !term ||
        a.title?.toLowerCase().includes(term) ||
        a.content?.toLowerCase().includes(term);

      if (!matchesSearch) return false;
      if (activeFilter === "all") return true;

      const haystack = `${a.priority || ""} ${a.category || ""} ${a.title || ""} ${a.content || ""}`.toLowerCase();
      if (activeFilter === "urgent") {
        return Boolean(a.is_urgent) || /urgent|important|suspension|deadline|mandatory|emergency|advisory/.test(haystack);
      }
      if (activeFilter === "academic") {
        return /academic|exam|enrollment|grade|class|semester|registrar/.test(haystack);
      }
      if (activeFilter === "administrative") {
        return /admin|office|memorandum|policy|tuition|schedule|holiday/.test(haystack);
      }
      if (activeFilter === "student-affairs") {
        return /student|org|council|scholarship|wellness|club|dorm/.test(haystack);
      }
      return true;
    });
  }, [search, activeFilter, announcements]);

  const showPinnedBanner = !search.trim() && activeFilter === "all" && filtered.length > 0;
  const pinnedItem = showPinnedBanner ? filtered[0] : null;
  const remainingItems = showPinnedBanner ? filtered.slice(1) : filtered;
  const visibleItems = showAll ? remainingItems : remainingItems.slice(0, 6);

  const selectedBlocks = useMemo(() => {
    if (!selectedItem) return [];
    return parseArticleBlocks(selectedItem.content);
  }, [selectedItem]);

  const handleCopyNoticeLink = async () => {
    if (!selectedItem) return;
    const url = `${window.location.origin}/announcements?id=${selectedItem.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard API fallback ignored if blocked
    }
  };

  const selectedMeta = selectedItem ? getNoticeMeta(selectedItem, false) : null;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full flex flex-col relative">
        {/* EDITORIAL HEADER & CONTROLS */}
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 mb-8 shadow-sm flex flex-col gap-6 shrink-0">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-2">
                Official Advisories &amp; Campus Bulletins
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-[#1A1A1A] dark:text-[#EAEAEA]">
                Announcements
              </h1>
              <p className="mt-2.5 font-sans text-sm sm:text-base text-[#55524C] dark:text-[#A3A3A3] max-w-2xl leading-relaxed">
                Verified campus memoranda, academic advisories, and official institutional notices.
              </p>
            </div>

            <div className="relative w-full md:w-80 group">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] group-focus-within:text-[#7A1324] transition-colors"
                size={16}
              />
              <input
                type="text"
                aria-label="Search official announcements"
                placeholder="Search notices &amp; memoranda..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setShowAll(false);
                }}
                className="w-full rounded-xl bg-[#FAF9F6] dark:bg-[#121212] border border-[#E5E2DC] dark:border-[#2A2A2A] py-2.5 pl-10 pr-4 text-sm font-sans text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] outline-none focus:border-[#7A1324] transition-colors"
              />
            </div>
          </div>

          {/* Priority & Category Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter announcements">
              {FILTER_TABS.map((tab) => {
                const active = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveFilter(tab.id);
                      setShowAll(false);
                    }}
                    className={`px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                      active
                        ? "bg-[#7A1324] text-white border-[#7A1324] font-bold"
                        : "bg-white dark:bg-[#1E1E1E] text-[#76726B] dark:text-[#A3A3A3] border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324] dark:hover:border-[#E06C75] hover:text-[#1A1A1A] dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3]">
              {filtered.length} {filtered.length === 1 ? "Notice" : "Notices"}
            </span>
          </div>
        </header>

        {loading ? (
          <div className="space-y-8 animate-pulse">
            <div className="h-52 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-64 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
              ))}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] flex-1">
            <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
              No campus announcements matched your current filter.
            </p>
          </div>
        ) : (
          <div className="flex flex-col w-full pb-10">
            {/* PINNED / URGENT ADVISORY CALLOUT */}
            {pinnedItem && (() => {
              const meta = getNoticeMeta(pinnedItem, true);
              return (
                <section
                  aria-label="Pinned advisory"
                  className="mb-10 border border-[#E5E2DC] dark:border-[#2A2A2A] border-l-4 border-l-[#7A1324] bg-[#F3F1EC] dark:bg-[#18181B] p-6 sm:p-8"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className={pinnedItem.image_url ? "lg:col-span-8" : "lg:col-span-12"}>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-wider tabular-nums mb-3">
                        <span className="bg-[#7A1324] text-white px-2.5 py-0.5 font-bold">
                          Urgent Advisory
                        </span>
                        <span className="text-[#76726B] dark:text-[#A3A3A3]">
                          {meta.memoNumber}
                        </span>
                        <span className="text-[#76726B] dark:text-[#A3A3A3]">&bull;</span>
                        <span className="text-[#76726B] dark:text-[#A3A3A3]">
                          {formatDate(pinnedItem.created_at)}
                        </span>
                      </div>

                      <h2
                        onClick={() => setSelectedItem(pinnedItem)}
                        className="text-2xl sm:text-3xl font-serif font-bold tracking-tight leading-[1.15] text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1324] dark:hover:text-[#E06C75] transition-colors cursor-pointer mb-3"
                      >
                        {cleanEditorialText(pinnedItem.title)}
                      </h2>

                      <p className="font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed max-w-3xl line-clamp-3 mb-5">
                        {cleanEditorialText(pinnedItem.content)}
                      </p>

                      <button
                        type="button"
                        onClick={() => setSelectedItem(pinnedItem)}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                      >
                        Read Full Notice <ArrowRight size={13} />
                      </button>
                    </div>

                    {pinnedItem.image_url && (
                      <div
                        className="lg:col-span-4 aspect-[16/10] border border-[#E5E2DC] dark:border-[#2A2A2A] relative cursor-pointer bg-[#1A1A1A] overflow-hidden group"
                        onClick={() => setViewerImage(pinnedItem.image_url)}
                      >
                        <SmartImage
                          src={pinnedItem.image_url}
                          alt={cleanEditorialText(pinnedItem.title)}
                          mode="card"
                          fit="cover"
                          containerClassName="w-full h-full bg-[#1A1A1A]"
                          className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                          fallbackLabel="Official Campus Advisory"
                          fallbackIcon={Bell}
                        />
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Maximize2 className="text-white" size={20} />
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              );
            })()}

            {/* 2-COLUMN BULLETIN GRID */}
            {remainingItems.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 w-full">
                {visibleItems.map((item) => {
                  const meta = getNoticeMeta(item, false);
                  return (
                    <article
                      key={item.id}
                      className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324] dark:hover:border-[#E06C75] flex flex-col transition-colors group overflow-hidden"
                    >
                      {item.image_url && (
                        <div
                          className="w-full aspect-[16/9] border-b border-[#E5E2DC] dark:border-[#2A2A2A] relative cursor-pointer bg-[#1A1A1A] overflow-hidden shrink-0"
                          onClick={() => setViewerImage(item.image_url)}
                        >
                          <SmartImage
                            src={item.image_url}
                            alt={cleanEditorialText(item.title)}
                            mode="card"
                            fit="cover"
                            containerClassName="w-full h-full bg-[#1A1A1A]"
                            className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                            fallbackLabel="Official Campus Advisory"
                            fallbackIcon={Bell}
                          />
                          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Maximize2 className="text-white" size={22} />
                          </div>
                        </div>
                      )}

                      <div className="p-6 flex flex-col flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3.5 border-b border-[#E5E2DC] dark:border-[#2A2A2A] font-mono text-[10px] uppercase tracking-wider tabular-nums">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 font-bold ${
                                meta.isUrgent
                                  ? "bg-[#7A1324] text-white"
                                  : "bg-[#FAF9F6] dark:bg-[#181818] border border-[#E5E2DC] dark:border-[#2A2A2A] text-[#7A1324] dark:text-[#E06C75]"
                              }`}
                            >
                              {meta.categoryLabel}
                            </span>
                            <span className="text-[#76726B] dark:text-[#A3A3A3]">
                              {meta.memoNumber}
                            </span>
                          </div>
                          <span className="text-[#76726B] dark:text-[#A3A3A3]">
                            {formatDate(item.created_at)}
                          </span>
                        </div>

                        <h2
                          className="text-xl sm:text-2xl font-serif font-bold tracking-tight leading-snug text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors line-clamp-2 cursor-pointer mb-3"
                          title="Click to read full announcement"
                          onClick={() => setSelectedItem(item)}
                        >
                          {cleanEditorialText(item.title)}
                        </h2>

                        <p className="font-sans text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed flex-1 line-clamp-3">
                          {cleanEditorialText(item.content)}
                        </p>

                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="mt-5 self-start inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                        >
                          Read Full Notice <ArrowRight size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {remainingItems.length > 6 && (
              <div className="flex justify-center mt-12">
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  className="px-7 py-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] text-[#7A1324] dark:text-[#E06C75] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#7A1324] hover:text-white hover:border-[#7A1324] transition-colors"
                >
                  {showAll ? "Show Fewer Notices" : `View All ${filtered.length} Notices`}
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* READ FULL NOTICE — OFFICIAL CAMPUS BULLETIN DOCUMENT MODAL */}
      {selectedItem && selectedMeta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-[#FAF9F6] dark:bg-[#18181B] w-[95vw] max-w-5xl max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5E2DC] dark:border-neutral-800 border-t-4 border-t-[#7A1324] relative flex flex-col custom-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Top Close Bar */}
            <div className="sticky top-0 z-10 bg-[#FAF9F6]/95 dark:bg-[#18181B]/95 backdrop-blur-sm border-b border-[#E5E2DC] dark:border-neutral-800 px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] inline-flex items-center gap-1.5 truncate">
                <Bell size={12} className="shrink-0" />
                Official Campus Bulletin &bull; {formatDate(selectedItem.created_at)}
              </span>
              <button
                type="button"
                aria-label="Close announcement modal"
                onClick={() => setSelectedItem(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center bg-white dark:bg-[#1E1E1E] text-[#1A1A1A] dark:text-[#EAEAEA] border border-[#E5E2DC] dark:border-neutral-800 hover:border-[#7A1324] hover:text-[#7A1324] transition-colors shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Full-Width Editorial Title & 4-Cell Metadata Header */}
            <div className="p-5 sm:p-8 lg:p-10 pb-0 sm:pb-0 lg:pb-0">
              <div className="border-b border-[#E5E2DC] dark:border-neutral-800 pb-6 mb-6">
                <div className="flex flex-wrap items-center gap-2.5 mb-3 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-[#7A1324] dark:text-[#E06C75]">
                    Official Campus Bulletin
                  </span>
                  <span className="text-[#76726B] dark:text-[#A3A3A3]">&bull;</span>
                  <span
                    className={`px-2.5 py-0.5 ${
                      selectedMeta.isUrgent
                        ? "bg-[#7A1324] text-white"
                        : "bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 text-[#1A1A1A] dark:text-[#EAEAEA]"
                    }`}
                  >
                    {selectedMeta.isUrgent ? "Urgent Advisory" : selectedMeta.categoryLabel}
                  </span>
                </div>

                <h2 className="text-2xl sm:text-4xl font-serif font-black tracking-tight leading-tight text-[#1A1A1A] dark:text-[#EAEAEA] break-words">
                  {cleanEditorialText(selectedItem.title)}
                </h2>

                {/* 4-Cell Space Mono Metadata Strip */}
                <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-[11px] uppercase tracking-wider tabular-nums">
                  <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                    <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                      Date Issued
                    </span>
                    <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                      {formatDate(selectedItem.created_at)}
                    </span>
                  </div>
                  <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                    <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                      Issuing Office
                    </span>
                    <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                      {selectedMeta.issuingOffice}
                    </span>
                  </div>
                  <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                    <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                      Reference No.
                    </span>
                    <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                      {selectedMeta.memoNumber}
                    </span>
                  </div>
                  <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                    <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                      Classification
                    </span>
                    <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                      {selectedMeta.categoryLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Balanced Two-Column Document Body */}
            {(() => {
              const renderBlock = (block, i, withDropCap = false) => {
                if (block.type === "heading") {
                  return (
                    <div
                      key={i}
                      className="bg-[#F3F1EC] dark:bg-[#1E1E1E] border-l-2 border-[#7A1324] px-4 py-3 my-2"
                    >
                      <h3 className="text-lg font-serif font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {block.text}
                      </h3>
                    </div>
                  );
                }
                if (block.type === "bullet") {
                  return (
                    <div key={i} className="flex items-start gap-3 pl-2">
                      <span className="mt-3 w-1.5 h-1.5 bg-[#7A1324] shrink-0 rounded-full" />
                      <p>{block.text}</p>
                    </div>
                  );
                }
                return (
                  <p
                    key={i}
                    className={
                      withDropCap
                        ? "first-letter:float-left first-letter:text-5xl first-letter:font-serif first-letter:font-black first-letter:leading-[0.82] first-letter:mr-3 first-letter:mt-1 first-letter:text-[#7A1324] dark:first-letter:text-[#E06C75]"
                        : ""
                    }
                  >
                    {block.text}
                  </p>
                );
              };

              const hasImg = Boolean(selectedItem.image_url);
              let leftBlocks = [];
              let rightBlocks = selectedBlocks;
              if (hasImg && selectedBlocks.length >= 2) {
                const splitAt = Math.max(1, Math.floor(selectedBlocks.length * 0.35));
                leftBlocks = selectedBlocks.slice(0, splitAt);
                rightBlocks = selectedBlocks.slice(splitAt);
              } else if (hasImg && selectedBlocks.length === 1 && selectedBlocks[0].type === "paragraph") {
                const sentences = selectedBlocks[0].text.match(/[^.!?]+[.!?]+/g) || [selectedBlocks[0].text];
                if (sentences.length >= 2) {
                  const mid = Math.max(1, Math.floor(sentences.length / 2));
                  leftBlocks = [{ type: "paragraph", text: sentences.slice(0, mid).join(" ").trim() }];
                  rightBlocks = [{ type: "paragraph", text: sentences.slice(mid).join(" ").trim() }];
                }
              }
              const firstRightParaIdx = rightBlocks.findIndex((b) => b.type === "paragraph");

              const renderFooter = () => (
                <div className="mt-8 pt-6 border-t border-[#E5E2DC] dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopyNoticeLink}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition-colors"
                    >
                      {copiedLink ? <Check size={13} className="text-[#7A1324]" /> : <Link2 size={13} />}
                      {copiedLink ? "Link Copied" : "Copy Notice Link"}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition-colors"
                    >
                      <Printer size={13} />
                      Print
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="px-4 py-2 bg-[#7A1324] text-white font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-[#5E0E1B] transition-colors"
                  >
                    Back / Close
                  </button>
                </div>
              );

              return (
                <div className="px-5 sm:px-8 lg:px-10 pb-6 sm:pb-8 lg:pb-10">
                  {hasImg ? (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                      {/* Left Column: Auto-Fit Graphic + Opening Paragraphs */}
                      <div className="md:col-span-5 space-y-5">
                        <figure className="flex flex-col">
                          <div
                            onClick={() => setViewerImage(selectedItem.image_url)}
                            className="bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 flex items-center justify-center overflow-hidden cursor-zoom-in group"
                          >
                            <img
                              src={selectedItem.image_url}
                              alt={cleanEditorialText(selectedItem.title)}
                              className="w-full h-auto max-h-[55vh] object-contain group-hover:scale-[1.01] transition-transform duration-200"
                            />
                          </div>
                          <figcaption className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] flex items-center justify-between gap-2">
                            <span>{selectedMeta.memoNumber}</span>
                            <span>Click graphic to enlarge</span>
                          </figcaption>
                        </figure>

                        {leftBlocks.length > 0 && (
                          <div className="pt-4 border-t border-[#E5E2DC] dark:border-neutral-800 font-sans text-[#2A2A2A] dark:text-[#D4D4D4] text-base leading-[1.75] space-y-4">
                            {leftBlocks.map((b, i) => renderBlock(b, i, false))}
                          </div>
                        )}
                      </div>

                      {/* Right Column: Remaining Narrative + Drop Cap + Action Footer */}
                      <div className="md:col-span-7 md:border-l md:border-[#E5E2DC] dark:md:border-neutral-800 md:pl-8 flex flex-col">
                        <div className="font-sans text-[#2A2A2A] dark:text-[#D4D4D4] text-base sm:text-[17px] leading-[1.75] space-y-4">
                          {rightBlocks.map((b, i) => renderBlock(b, i, i === firstRightParaIdx))}
                        </div>

                        {(selectedItem.attachment_url || selectedItem.pdf_url) && (
                          <div className="mt-6 pt-4 border-t border-[#E5E2DC] dark:border-neutral-800">
                            <a
                              href={selectedItem.attachment_url || selectedItem.pdf_url}
                              target="_blank"
                              rel="noreferrer"
                              download
                              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F3F1EC] dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:border-[#7A1324] transition-colors"
                            >
                              <Download size={14} />
                              Download Official Attachment
                            </a>
                          </div>
                        )}

                        {renderFooter()}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="columns-1 md:columns-2 md:gap-10 md:[column-rule:1px_solid_#E5E2DC] dark:md:[column-rule:1px_solid_#262626] font-sans text-[#2A2A2A] dark:text-[#D4D4D4] text-base sm:text-[17px] leading-[1.75] space-y-4">
                        {selectedBlocks.map((b, i) => renderBlock(b, i, i === firstRightParaIdx))}
                      </div>

                      {(selectedItem.attachment_url || selectedItem.pdf_url) && (
                        <div className="mt-6 pt-4 border-t border-[#E5E2DC] dark:border-neutral-800">
                          <a
                            href={selectedItem.attachment_url || selectedItem.pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            download
                            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F3F1EC] dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:border-[#7A1324] transition-colors"
                          >
                            <Download size={14} />
                            Download Official Attachment
                          </a>
                        </div>
                      )}

                      {renderFooter()}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* FULL SCREEN IMAGE VIEWER */}
      {viewerImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 backdrop-blur-md"
          onClick={() => setViewerImage(null)}
        >
          <button
            type="button"
            aria-label="Close image viewer"
            onClick={() => setViewerImage(null)}
            className="absolute top-4 right-4 md:top-6 md:right-6 p-2 text-white hover:text-[#E06C75] transition-colors z-10"
          >
            <X size={26} />
          </button>
          <div
            className="w-full max-w-6xl max-h-screen p-4 md:p-12 flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <SmartImage
              src={viewerImage}
              mode="lightbox"
              fit="contain"
              loading="eager"
              containerClassName="border border-[#2A2A2A] shadow-2xl bg-[#121212]"
              alt="Official notice full view"
              showDimensionsBadge
            />
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
