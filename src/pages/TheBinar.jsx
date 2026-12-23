import { useEffect, useState, useMemo } from "react";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import {
  Search,
  X,
  Play,
  Film,
  BookOpen,
  Headphones,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ArrowRight,
} from "lucide-react";
import {
  PUBLICATION,
  formatDate,
  isYouTubeUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "../utils/editorial";

const FORMAT_TABS = [
  { id: "all", label: "All Releases" },
  { id: "video", label: "Video & Broadcast" },
  { id: "documentary", label: "Documentaries" },
  { id: "print", label: "Digital Print Issues" },
  { id: "audio", label: "Podcasts/Audio" },
];

function classifyRelease(item) {
  const haystack = `${item?.media_type || ""} ${item?.format || ""} ${item?.category || ""} ${item?.title || ""} ${item?.excerpt || ""}`.toLowerCase();
  if (item?.pdf_url || /print|issue|magazine|folio|pdf|edition|vol\./.test(haystack)) {
    return "print";
  }
  if (/podcast|audio|radio|sound/.test(haystack)) {
    return "audio";
  }
  if (/documentary|docu|special report|short film/.test(haystack)) {
    return "documentary";
  }
  return "video";
}

function getFormatLabel(type) {
  switch (type) {
    case "print":
      return "Digital Edition";
    case "documentary":
      return "Documentary";
    case "audio":
      return "Podcast / Audio";
    default:
      return "Video Broadcast";
  }
}

export default function TheBinar() {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState(null);
  const [search, setSearch] = useState("");
  const [activeFormat, setActiveFormat] = useState("all");
  const [pdfZoom, setPdfZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    document.title = `The Binary | ${PUBLICATION.name}`;
    fetchVideos();
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setViewer(null);
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  useEffect(() => {
    setPdfZoom(100);
    setIsFullscreen(false);
  }, [viewer]);

  const fetchVideos = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("videos")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setVideos(data || []);
    } catch (err) {
      console.error("Failed to fetch multimedia broadcasts:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredVideos = useMemo(() => {
    const term = search.trim().toLowerCase();
    return videos.filter((v) => {
      const matchesSearch =
        !term ||
        v.title?.toLowerCase().includes(term) ||
        v.excerpt?.toLowerCase().includes(term) ||
        v.author_name?.toLowerCase().includes(term);
      if (!matchesSearch) return false;
      if (activeFormat === "all") return true;
      return classifyRelease(v) === activeFormat;
    });
  }, [videos, search, activeFormat]);

  const heroItem = !search.trim() && activeFormat === "all" && filteredVideos.length > 0 ? filteredVideos[0] : null;
  const remainingItems = heroItem ? filteredVideos.slice(1) : filteredVideos;

  const printItems = useMemo(
    () => remainingItems.filter((item) => classifyRelease(item) === "print"),
    [remainingItems]
  );
  const mediaItems = useMemo(
    () => remainingItems.filter((item) => classifyRelease(item) !== "print"),
    [remainingItems]
  );

  const upNextQueue = useMemo(() => {
    if (!viewer) return [];
    return videos.filter((v) => v.id !== viewer.id).slice(0, 3);
  }, [videos, viewer]);

  const viewerIsPrint = viewer ? classifyRelease(viewer) === "print" : false;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full">
        {/* EDITORIAL MASTHEAD HEADER */}
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 mb-6 shadow-sm">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] mb-2">
            Multimedia, Broadcast &amp; Digital Print Editions
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15] text-[#1A1A1A] dark:text-[#EAEAEA]">
            The Binary
          </h1>
          <p className="mt-2 font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] max-w-2xl">
            Campus video journalism, documentary features, audio dispatches, and archived digital print editions from {PUBLICATION.name}.
          </p>
        </header>

        {/* FORMAT FILTER BAR */}
        <div className="border-y border-[#E5E2DC] dark:border-neutral-800 py-3 my-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter The Binary releases">
            {FORMAT_TABS.map((tab) => {
              const active = activeFormat === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFormat(tab.id)}
                  className={`px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                    active
                      ? "bg-[#7A1324] text-white font-bold"
                      : "bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 text-[#76726B] dark:text-[#A3A3A3] hover:border-[#7A1324] dark:hover:border-[#E06C75] hover:text-[#1A1A1A] dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 group">
            <Search
              className="absolute left-0 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] group-focus-within:text-[#7A1324] transition-colors"
              size={15}
            />
            <input
              type="text"
              aria-label="Search The Binary releases"
              placeholder="Search broadcasts &amp; issues..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent border-b border-[#E5E2DC] dark:border-neutral-800 py-1.5 pl-6 pr-3 text-sm font-sans text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] outline-none focus:border-[#7A1324] transition-colors"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-8 animate-pulse">
            <div className="h-80 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-neutral-800" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-80 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-neutral-800" />
              ))}
            </div>
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="text-center py-20 border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E]">
            <Film size={32} className="mx-auto text-[#76726B] mb-3" />
            <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
              No releases matched your current filter or search.
            </p>
          </div>
        ) : (
          <div className="space-y-12 pb-10">
            {/* FEATURED RELEASE SPOTLIGHT */}
            {heroItem && (() => {
              const heroType = classifyRelease(heroItem);
              const heroIsPrint = heroType === "print";
              const ytThumb = isYouTubeUrl(heroItem.video_url)
                ? getYouTubeThumbnailUrl(heroItem.video_url)
                : "";
              const spotlightLabel = heroItem.volume
                ? `LATEST RELEASE • VOL. ${heroItem.volume}`
                : `LATEST RELEASE • ${getFormatLabel(heroType).toUpperCase()}`;

              return (
                <section
                  aria-label="Featured release spotlight"
                  className="grid grid-cols-1 lg:grid-cols-12 border border-[#E5E2DC] dark:border-neutral-800 bg-[#F3F1EC] dark:bg-[#18181B] overflow-hidden group"
                >
                  <div
                    className={`lg:col-span-7 relative overflow-hidden cursor-pointer border-b lg:border-b-0 lg:border-r border-[#E5E2DC] dark:border-neutral-800 ${
                      heroIsPrint
                        ? "bg-[#E9E5DC] dark:bg-[#141416] flex items-center justify-center p-8"
                        : "aspect-video lg:aspect-auto lg:min-h-[340px] bg-black"
                    }`}
                    onClick={() => setViewer(heroItem)}
                  >
                    {heroIsPrint ? (
                      <div className="w-56 sm:w-64 aspect-[3/4] relative border border-[#1A1A1A]/20 dark:border-white/15 bg-white dark:bg-[#1E1E1E] shadow-[inset_10px_0_18px_rgba(0,0,0,0.16),0_12px_24px_rgba(0,0,0,0.12)] overflow-hidden">
                        {heroItem.cover_url || heroItem.thumbnail_url || ytThumb ? (
                          <SmartImage
                            src={heroItem.cover_url || heroItem.thumbnail_url || ytThumb}
                            mode="card"
                            fit="cover"
                            containerClassName="w-full h-full"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                            alt={heroItem.title}
                            fallbackLabel="Digital Issue"
                            fallbackIcon={BookOpen}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#FAF9F6] dark:bg-[#1E1E1E]">
                            <BookOpen size={36} className="text-[#7A1324] mb-3" />
                            <p className="font-mono text-[10px] uppercase tracking-wider text-[#7A1324] font-bold">
                              Digital Print Edition
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {ytThumb || heroItem.thumbnail_url ? (
                          <SmartImage
                            src={ytThumb || heroItem.thumbnail_url}
                            mode="thumbnail"
                            fit="cover"
                            containerClassName="w-full h-full"
                            className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                            alt={heroItem.title}
                            fallbackLabel="Broadcast"
                            fallbackIcon={Film}
                          />
                        ) : heroItem.video_url ? (
                          <video
                            src={heroItem.video_url}
                            className="w-full h-full object-cover opacity-85"
                            muted
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-500">
                            <Film size={40} />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                          <div className="bg-[#7A1324] p-4 rounded-full text-white shadow-lg group-hover:scale-105 transition-transform">
                            {heroType === "audio" ? (
                              <Headphones size={24} />
                            ) : (
                              <Play fill="currentColor" size={24} />
                            )}
                          </div>
                        </div>
                        <span className="absolute bottom-3 right-3 bg-[#0F0F11]/90 text-white font-mono text-[11px] font-bold uppercase tracking-wider tabular-nums px-2.5 py-1 border border-white/15">
                          {heroItem.duration || "FEATURE"}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-4">
                      <span className="inline-block bg-[#7A1324] text-white font-mono text-[11px] font-bold uppercase tracking-wider tabular-nums px-2.5 py-1">
                        {spotlightLabel}
                      </span>

                      <h2
                        onClick={() => setViewer(heroItem)}
                        className="font-serif font-black tracking-tight text-2xl sm:text-3xl text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1324] dark:hover:text-[#E06C75] transition-colors cursor-pointer leading-[1.15]"
                      >
                        {heroItem.title}
                      </h2>

                      {(heroItem.excerpt || heroItem.content) && (
                        <p className="font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed line-clamp-3">
                          {heroItem.excerpt || heroItem.content}
                        </p>
                      )}
                    </div>

                    <div className="pt-5 border-t border-[#E5E2DC] dark:border-neutral-800 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3]">
                        <span>{heroItem.author_name || "Multimedia Desk"}</span>
                        <span>{formatDate(heroItem.created_at)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setViewer(heroItem)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider transition-colors"
                      >
                        {heroIsPrint ? "Read Digital Edition" : "Watch Feature"}
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* VIDEO, DOCUMENTARY & AUDIO GRID ARCHIVE */}
            {mediaItems.length > 0 && (
              <section aria-label="Broadcast and multimedia archive">
                <div className="flex items-center justify-between mb-6 pb-2 border-b border-[#E5E2DC] dark:border-neutral-800">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA]">
                    Broadcasts &amp; Multimedia Dispatches
                  </h2>
                  <span className="font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3]">
                    {mediaItems.length} {mediaItems.length === 1 ? "Release" : "Releases"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {mediaItems.map((v) => {
                    const itemType = classifyRelease(v);
                    const ytThumb = isYouTubeUrl(v.video_url)
                      ? getYouTubeThumbnailUrl(v.video_url)
                      : "";
                    const thumbSrc = ytThumb || v.thumbnail_url || "";

                    return (
                      <article
                        key={v.id}
                        className="group flex flex-col border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] dark:hover:border-[#E06C75] transition-colors"
                      >
                        <div
                          className="aspect-video relative overflow-hidden bg-black cursor-pointer border-b border-[#E5E2DC] dark:border-neutral-800"
                          onClick={() => setViewer(v)}
                        >
                          {thumbSrc ? (
                            <SmartImage
                              src={thumbSrc}
                              mode="thumbnail"
                              fit="cover"
                              containerClassName="w-full h-full"
                              className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                              alt={v.title}
                              fallbackLabel="Broadcast"
                              fallbackIcon={Film}
                            />
                          ) : v.video_url ? (
                            <video
                              src={v.video_url}
                              className="w-full h-full object-cover opacity-85"
                              muted
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-neutral-500">
                              <Film size={32} />
                            </div>
                          )}

                          <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 transition-colors flex items-center justify-center">
                            <div className="bg-[#7A1324] p-3.5 rounded-full text-white group-hover:scale-105 transition-transform">
                              {itemType === "audio" ? (
                                <Headphones size={19} />
                              ) : (
                                <Play fill="currentColor" size={19} />
                              )}
                            </div>
                          </div>

                          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                            <span className="bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5">
                              {getFormatLabel(itemType)}
                            </span>
                            {v.duration && (
                              <span className="bg-[#0F0F11]/90 text-white font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums px-2 py-0.5">
                                {v.duration}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-5 flex-1 flex flex-col">
                          <h3
                            className="text-xl font-serif font-bold tracking-tight leading-snug mb-2 group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors cursor-pointer text-[#1A1A1A] dark:text-[#EAEAEA]"
                            onClick={() => setViewer(v)}
                          >
                            {v.title}
                          </h3>

                          {v.excerpt && (
                            <p className="font-sans text-sm text-[#4A4742] dark:text-[#B5B5B5] line-clamp-2 mb-4 flex-1 leading-relaxed">
                              {v.excerpt}
                            </p>
                          )}

                          <div className="font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3] border-t border-[#E5E2DC] dark:border-neutral-800 pt-3 mt-auto flex items-center justify-between gap-2">
                            <span className="truncate">{v.author_name || "Multimedia Desk"}</span>
                            <span className="shrink-0">{formatDate(v.created_at)}</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* DIGITAL PRINT EDITIONS SHELF */}
            {printItems.length > 0 && (
              <section aria-label="Digital print editions shelf">
                <div className="flex items-center justify-between mb-6 pb-2 border-b border-[#E5E2DC] dark:border-neutral-800">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA]">
                    Digital Print Editions Shelf
                  </h2>
                  <span className="font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3]">
                    {printItems.length} {printItems.length === 1 ? "Issue" : "Issues"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {printItems.map((issue) => {
                    const issueCode =
                      issue.volume || issue.issue_number
                        ? `VOL. ${issue.volume || "01"} • ISSUE ${issue.issue_number || "01"}`
                        : "DIGITAL EDITION";

                    return (
                      <article
                        key={issue.id}
                        className="group flex flex-col border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] dark:hover:border-[#E06C75] transition-colors p-5"
                      >
                        <div
                          onClick={() => setViewer(issue)}
                          className="aspect-[3/4] relative overflow-hidden cursor-pointer border border-[#E5E2DC] dark:border-neutral-800 bg-[#F3F1EC] dark:bg-[#141416] shadow-[inset_8px_0_16px_rgba(0,0,0,0.14)] mb-5"
                        >
                          {issue.cover_url || issue.thumbnail_url ? (
                            <SmartImage
                              src={issue.cover_url || issue.thumbnail_url}
                              mode="card"
                              fit="cover"
                              containerClassName="w-full h-full"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              alt={issue.title}
                              fallbackLabel="Print Edition"
                              fallbackIcon={BookOpen}
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                              <BookOpen size={36} className="text-[#7A1324] mb-3" />
                              <p className="font-serif font-bold text-lg text-[#1A1A1A] dark:text-[#EAEAEA]">
                                {issue.title}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums text-[#7A1324] dark:text-[#E06C75] mb-2">
                          <span>{issueCode}</span>
                          <span className="text-[#76726B] dark:text-[#A3A3A3]">
                            {formatDate(issue.created_at)}
                          </span>
                        </div>

                        <h3
                          onClick={() => setViewer(issue)}
                          className="text-xl font-serif font-bold tracking-tight leading-snug mb-2 group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors cursor-pointer text-[#1A1A1A] dark:text-[#EAEAEA]"
                        >
                          {issue.title}
                        </h3>

                        {issue.excerpt && (
                          <p className="font-sans text-sm text-[#4A4742] dark:text-[#B5B5B5] line-clamp-2 mb-4 flex-1">
                            {issue.excerpt}
                          </p>
                        )}

                        <button
                          type="button"
                          onClick={() => setViewer(issue)}
                          className="mt-auto self-start inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                        >
                          Open Digital Reader <ArrowRight size={13} />
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* CINEMA VIDEO THEATER & DIGITAL ISSUE READER MODAL */}
      {viewer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6 bg-[#0F0F11]/95 backdrop-blur-md"
          onClick={() => setViewer(null)}
        >
          {viewerIsPrint ? (
            /* DIGITAL ISSUE / PDF FLIPBOOK VIEWER */
            <div
              className={`w-full ${
                isFullscreen ? "max-w-none h-screen" : "max-w-6xl h-[92dvh]"
              } bg-[#18181B] text-[#EAEAEA] border border-neutral-800 shadow-2xl flex flex-col overflow-hidden`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Minimal Space Mono Top Toolbar */}
              <div className="bg-[#0F0F11] border-b border-neutral-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 shrink-0">
                    The Binary Reader
                  </span>
                  <span className="font-mono text-xs uppercase tracking-wider truncate text-[#EAEAEA]">
                    {viewer.title}
                  </span>
                </div>

                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider tabular-nums">
                  <span className="hidden sm:inline text-[#A3A3A3] mr-2">
                    Page 1
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setPdfZoom((z) => Math.max(70, z - 15))}
                    className="p-2 border border-neutral-700 hover:border-[#7A1324] text-[#EAEAEA] transition-colors"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span className="px-2 text-xs text-[#EAEAEA]">{pdfZoom}%</span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setPdfZoom((z) => Math.min(160, z + 15))}
                    className="p-2 border border-neutral-700 hover:border-[#7A1324] text-[#EAEAEA] transition-colors"
                  >
                    <ZoomIn size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle fullscreen"
                    onClick={() => setIsFullscreen((f) => !f)}
                    className="p-2 border border-neutral-700 hover:border-[#7A1324] text-[#EAEAEA] transition-colors"
                  >
                    {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                  {(viewer.pdf_url || viewer.video_url) && (
                    <a
                      href={viewer.pdf_url || viewer.video_url}
                      download
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-bold transition-colors"
                    >
                      <Download size={13} />
                      <span className="hidden sm:inline">Download PDF</span>
                    </a>
                  )}
                  <button
                    type="button"
                    aria-label="Close reader"
                    onClick={() => setViewer(null)}
                    className="p-2 border border-neutral-700 hover:border-[#E06C75] text-[#EAEAEA] transition-colors ml-1"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Reader Canvas */}
              <div className="flex-1 overflow-auto bg-[#121212] flex items-center justify-center p-4 sm:p-8">
                {viewer.pdf_url ? (
                  <iframe
                    src={viewer.pdf_url}
                    title={viewer.title}
                    style={{ width: `${pdfZoom}%` }}
                    className="h-full min-h-[70vh] border border-neutral-800 bg-white"
                  />
                ) : (
                  <div
                    style={{ transform: `scale(${pdfZoom / 100})` }}
                    className="max-w-2xl w-full bg-[#FAF9F6] text-[#1A1A1A] p-8 sm:p-12 border border-[#E5E2DC] shadow-2xl origin-top transition-transform"
                  >
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] mb-2">
                      {PUBLICATION.name} &bull; Digital Edition
                    </p>
                    <h2 className="text-3xl font-serif font-black tracking-tight mb-4">
                      {viewer.title}
                    </h2>
                    <p className="font-mono text-xs uppercase tracking-wider text-[#76726B] mb-6 pb-4 border-b border-[#E5E2DC]">
                      {formatDate(viewer.created_at)} &bull; {viewer.author_name || "Editorial Board"}
                    </p>
                    <p className="font-sans text-base leading-relaxed whitespace-pre-line">
                      {viewer.content || viewer.excerpt}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* CINEMA VIDEO PLAYER VIEW */
            <div
              className="w-full max-w-6xl max-h-[94dvh] overflow-y-auto bg-[#0F0F11] text-[#EAEAEA] border border-neutral-800 shadow-2xl relative flex flex-col custom-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Bar */}
              <div className="sticky top-0 z-10 bg-[#0F0F11]/95 backdrop-blur border-b border-neutral-800 px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 shrink-0">
                    The Binary Theater
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#A3A3A3] truncate">
                    {formatDate(viewer.created_at)}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close video player"
                  onClick={() => setViewer(null)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-neutral-800 text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#E06C75] transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* 16:9 Cinema Frame */}
              <div className="aspect-video bg-black w-full border-b border-neutral-800 shrink-0">
                {isYouTubeUrl(viewer.video_url) ? (
                  <iframe
                    src={getYouTubeEmbedUrl(viewer.video_url, { autoplay: true })}
                    title={viewer.title}
                    className="w-full h-full border-none"
                    allow="autoplay; encrypted-media"
                    allowFullScreen
                  />
                ) : (
                  <video src={viewer.video_url} controls autoPlay className="w-full h-full" />
                )}
              </div>

              {/* Editorial Info Bar & Up Next Queue */}
              <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#18181B]">
                <div className="lg:col-span-8 space-y-4">
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#E06C75]">
                    <span>{getFormatLabel(classifyRelease(viewer))}</span>
                    {viewer.duration && (
                      <>
                        <span>&bull;</span>
                        <span>{viewer.duration}</span>
                      </>
                    )}
                    <span>&bull;</span>
                    <span className="text-[#A3A3A3]">{formatDate(viewer.created_at)}</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-serif font-black tracking-tight leading-[1.15] text-white">
                    {viewer.title}
                  </h2>

                  {(viewer.content || viewer.excerpt) && (
                    <p className="font-sans text-[#D4D4D4] leading-relaxed text-sm sm:text-base whitespace-pre-line max-w-[65ch]">
                      {viewer.content || viewer.excerpt}
                    </p>
                  )}

                  <div className="pt-4 border-t border-neutral-800 font-mono text-[11px] uppercase tracking-wider text-[#A3A3A3]">
                    Production Credits:{" "}
                    <span className="text-white font-bold">
                      {viewer.author_name || "The Binary Multimedia Desk"}
                    </span>
                  </div>
                </div>

                {/* Up Next in The Binary Queue */}
                {upNextQueue.length > 0 && (
                  <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-neutral-800 pt-6 lg:pt-0 lg:pl-6 space-y-4">
                    <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#E06C75]">
                      Up Next in The Binary
                    </h3>
                    <div className="space-y-3">
                      {upNextQueue.map((nextItem) => (
                        <button
                          key={nextItem.id}
                          type="button"
                          onClick={() => setViewer(nextItem)}
                          className="w-full text-left p-3 border border-neutral-800 bg-[#0F0F11] hover:border-[#7A1324] transition-colors flex flex-col gap-1.5"
                        >
                          <span className="font-mono text-[10px] uppercase tracking-wider tabular-nums text-[#A3A3A3]">
                            {formatDate(nextItem.created_at)}
                          </span>
                          <span className="font-serif font-bold text-sm text-white line-clamp-2 leading-snug">
                            {nextItem.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <Footer />
    </div>
  );
}
