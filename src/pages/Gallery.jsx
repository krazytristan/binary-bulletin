import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Images,
  Maximize2,
  ZoomIn,
  ZoomOut,
  LayoutGrid,
  Rows3,
} from "lucide-react";
import { PUBLICATION, formatDate } from "../utils/editorial";

const FILTER_PILLS = [
  "All Photos",
  "Campus Life",
  "Events",
  "Sports",
  "Portraits",
  "Features",
];

export default function Gallery() {
  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All Photos");
  const [viewMode, setViewMode] = useState("masonry");

  const [viewer, setViewer] = useState(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [currentAlbum, setCurrentAlbum] = useState([]);
  const [currentTitle, setCurrentTitle] = useState("");
  const [currentMeta, setCurrentMeta] = useState({ date: "", credit: "" });
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    document.title = `Photo Gallery | ${PUBLICATION.name}`;
    fetchGallery();
    window.scrollTo(0, 0);
  }, []);

  const fetchGallery = async () => {
    setLoading(true);
    const [galRes, medRes] = await Promise.all([
      supabase
        .from("gallery")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("media")
        .select("*")
        .order("created_at", { ascending: false }),
    ]);

    const galleryAlbums = galRes.data || [];
    const existingUrls = new Set(
      galleryAlbums.flatMap((g) => (Array.isArray(g.images) ? g.images : []))
    );

    const mediaAlbums = (medRes.data || [])
      .filter((m) => m.is_public !== false)
      .map((m) => {
        const url = m.file_url || m.url || m.public_url;
        if (!url || existingUrls.has(url)) return null;
        const folderCategory =
          m.folder === "events"
            ? "Events"
            : m.folder === "articles"
              ? "Campus Life"
              : m.category || "Features";
        return {
          id: `media-${m.id}`,
          title: m.title || m.alt_text || m.caption || m.file_name || "Campus Dispatch",
          category: folderCategory,
          photographer: m.credit || m.uploaded_by || "Photojournalism Desk",
          created_at: m.created_at,
          images: [url],
        };
      })
      .filter(Boolean);

    const merged = [...galleryAlbums, ...mediaAlbums].sort(
      (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
    );

    setAlbums(merged);
    setLoading(false);
  };

  const filteredAlbums = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filterLower = activeFilter.toLowerCase();
    return albums.filter((e) => {
      const matchesSearch = !term || e.title?.toLowerCase().includes(term);
      const matchesFilter =
        activeFilter === "All Photos" ||
        e.category?.toLowerCase() === filterLower ||
        e.title?.toLowerCase().includes(filterLower);
      return matchesSearch && matchesFilter;
    });
  }, [albums, search, activeFilter]);

  const totalPhotosCount = useMemo(
    () =>
      filteredAlbums.reduce(
        (sum, alb) => sum + (Array.isArray(alb.images) ? alb.images.length : 0),
        0
      ),
    [filteredAlbums]
  );

  const openAlbum = (album, startIdx = 0) => {
    if (!album?.images || album.images.length === 0) return;
    setCurrentAlbum(album.images);
    setCurrentTitle(album.title || "Campus Photo Exhibit");
    setCurrentMeta({
      date: album.created_at ? formatDate(album.created_at) : "",
      credit: album.photographer || album.author_name || "Photojournalism Desk",
    });
    setViewerIndex(startIdx);
    setViewer(album.images[startIdx]);
    setZoomed(false);
  };

  const nextImage = useCallback(() => {
    if (currentAlbum.length === 0) return;
    const next = (viewerIndex + 1) % currentAlbum.length;
    setViewerIndex(next);
    setViewer(currentAlbum[next]);
    setZoomed(false);
  }, [viewerIndex, currentAlbum]);

  const prevImage = useCallback(() => {
    if (currentAlbum.length === 0) return;
    const prev = (viewerIndex - 1 + currentAlbum.length) % currentAlbum.length;
    setViewerIndex(prev);
    setViewer(currentAlbum[prev]);
    setZoomed(false);
  }, [viewerIndex, currentAlbum]);

  useEffect(() => {
    const handleKey = (e) => {
      if (!viewer) return;
      if (e.key === "ArrowRight") nextImage();
      if (e.key === "ArrowLeft") prevImage();
      if (e.key === "Escape") {
        setViewer(null);
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [viewer, nextImage, prevImage]);

  const featuredAlbum =
    !search.trim() && activeFilter === "All Photos" && filteredAlbums.length > 0
      ? filteredAlbums[0]
      : null;
  const remainingAlbums = featuredAlbum ? filteredAlbums.slice(1) : filteredAlbums;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full">
        {/* MASTHEAD SECTION HEADER */}
        <header className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75]">
              Visual Archives &amp; Photojournalism
            </p>
            <span className="font-mono text-xs uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] tabular-nums">
              Showing {totalPhotosCount} {totalPhotosCount === 1 ? "Photograph" : "Photographs"}
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif font-black tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
            Campus Photojournalism
          </h1>
          <p className="font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] max-w-2xl leading-relaxed">
            Documentary photo essays, student life dispatches, and visual coverage from AMA Computer College Lipa Campus.
          </p>
        </header>

        {/* FILTER & VIEW CONTROLS STRIP */}
        <div className="border-y border-[#E5E2DC] dark:border-neutral-800 py-3 my-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0 whitespace-nowrap">
            {FILTER_PILLS.map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setActiveFilter(pill)}
                className={`px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors shrink-0 ${
                  activeFilter === pill
                    ? "bg-[#7A1324] text-white font-bold"
                    : "bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 text-[#4A4742] dark:text-[#B5B5B5] hover:border-[#7A1324]"
                }`}
              >
                {pill}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative flex-1 sm:w-56 group">
              <Search
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] group-focus-within:text-[#7A1324]"
                size={14}
              />
              <input
                type="text"
                aria-label="Search photo gallery albums"
                placeholder="Search exhibits..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 py-1.5 pl-8 pr-3 text-xs text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] outline-none focus:border-[#7A1324]"
              />
            </div>

            <div className="inline-flex border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E]">
              <button
                type="button"
                onClick={() => setViewMode("masonry")}
                title="Masonry Grid"
                className={`p-1.5 transition-colors ${
                  viewMode === "masonry"
                    ? "bg-[#7A1324] text-white"
                    : "text-[#76726B] dark:text-[#A3A3A3] hover:text-[#1A1A1A] dark:hover:text-white"
                }`}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("essay")}
                title="Editorial Essay View"
                className={`p-1.5 transition-colors ${
                  viewMode === "essay"
                    ? "bg-[#7A1324] text-white"
                    : "text-[#76726B] dark:text-[#A3A3A3] hover:text-[#1A1A1A] dark:hover:text-white"
                }`}
              >
                <Rows3 size={15} />
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-neutral-800" />
            ))}
          </div>
        ) : (
          <div className="space-y-10">
            {/* FEATURED PHOTO ESSAY SPOTLIGHT */}
            {featuredAlbum && (
              <section
                onClick={() => openAlbum(featuredAlbum)}
                className="group cursor-pointer grid grid-cols-1 lg:grid-cols-12 border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] transition-colors overflow-hidden"
              >
                <div className="lg:col-span-8 aspect-[16/10] bg-[#1A1A1A] overflow-hidden relative">
                  {featuredAlbum.images?.[0] ? (
                    <SmartImage
                      src={featuredAlbum.images[0]}
                      alt={featuredAlbum.title}
                      mode="card"
                      fit="cover"
                      containerClassName="w-full h-full bg-[#1A1A1A]"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.015] transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-500">
                      <Images size={40} />
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between space-y-5 border-t lg:border-t-0 lg:border-l border-[#E5E2DC] dark:border-neutral-800">
                  <div className="space-y-3">
                    <span className="inline-block bg-[#7A1324] text-white px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider">
                      Featured Photo Essay
                    </span>
                    <h2 className="font-serif font-black tracking-tight text-2xl sm:text-3xl text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] leading-snug">
                      {featuredAlbum.title}
                    </h2>
                    <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">
                      {featuredAlbum.description ||
                        `A curated ${featuredAlbum.images?.length || 0}-photograph visual dispatch documenting campus life and student milestones at ${PUBLICATION.shortInstitution}.`}
                    </p>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-[#E5E2DC] dark:border-neutral-800">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                      Photo by {featuredAlbum.photographer || "Photojournalism Desk"} &bull; {formatDate(featuredAlbum.created_at)}
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] group-hover:underline underline-offset-4">
                      Open Full Essay ({featuredAlbum.images?.length || 0} Photos) &rarr;
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* RESPONSIVE MASONRY OR EDITORIAL ESSAY GRID */}
            {remainingAlbums.length > 0 ? (
              <div
                className={
                  viewMode === "masonry"
                    ? "columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6"
                    : "grid grid-cols-1 md:grid-cols-2 gap-8"
                }
              >
                {remainingAlbums.map((album) => {
                  const coverImage =
                    album.images && album.images.length > 0 ? album.images[0] : null;
                  const imageCount = album.images?.length || 0;

                  return (
                    <article
                      key={album.id}
                      onClick={() => openAlbum(album)}
                      className="break-inside-avoid group cursor-pointer border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] dark:hover:border-[#E06C75] transition-colors flex flex-col overflow-hidden"
                    >
                      <div
                        className={`relative overflow-hidden bg-[#1A1A1A] border-b border-[#E5E2DC] dark:border-neutral-800 ${
                          viewMode === "essay" ? "aspect-[16/10]" : ""
                        }`}
                      >
                        {coverImage ? (
                          <SmartImage
                            src={coverImage}
                            mode={viewMode === "masonry" ? "article" : "card"}
                            fit={viewMode === "masonry" ? "contain" : "cover"}
                            containerClassName="w-full h-full bg-[#1A1A1A]"
                            className="w-full h-auto object-cover transition-transform duration-500 group-hover:scale-[1.015]"
                            alt={album.title}
                            fallbackLabel="Album Cover"
                            fallbackIcon={Images}
                          />
                        ) : (
                          <div className="aspect-[4/3] w-full flex items-center justify-center text-neutral-500">
                            <Images size={32} />
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-end justify-between p-3.5">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white bg-[#7A1324] px-2 py-0.5">
                            {imageCount} {imageCount === 1 ? "Photo" : "Photos"}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-white bg-black/60 px-2 py-1">
                            <Maximize2 size={11} /> Expand
                          </span>
                        </div>
                      </div>

                      <div className="p-4 sm:p-5 space-y-2">
                        <h2 className="text-lg font-serif font-bold tracking-tight leading-snug group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors text-[#1A1A1A] dark:text-[#EAEAEA]">
                          {album.title}
                        </h2>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                          Photo: {album.photographer || "Photojournalism Desk"} &bull; {formatDate(album.created_at, { short: true })}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              !featuredAlbum && (
                <div className="text-center py-20 border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E]">
                  <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
                    No photo albums matched your filter.
                  </p>
                </div>
              )
            )}
          </div>
        )}
      </main>

      {/* IMMERSIVE DARK-ROOM LIGHTBOX VIEWER */}
      {viewer && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#0B0B0D]/95 backdrop-blur-sm text-white"
          onClick={() => {
            setViewer(null);
            setZoomed(false);
          }}
        >
          {/* TOP BAR */}
          <div
            className="px-4 sm:px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-4 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono text-xs font-bold text-[#E06C75] tabular-nums shrink-0">
                {String(viewerIndex + 1).padStart(2, "0")} / {String(currentAlbum.length).padStart(2, "0")}
              </span>
              <span className="text-white/20">|</span>
              <span className="font-mono text-xs uppercase tracking-wider text-white/80 truncate">
                {currentTitle}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/15 bg-white/5 hover:bg-white/15 font-mono text-[11px] uppercase tracking-wider transition-colors"
              >
                {zoomed ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
                <span className="hidden sm:inline">{zoomed ? "Fit" : "Zoom"}</span>
              </button>
              <button
                type="button"
                aria-label="Close photo viewer"
                onClick={() => {
                  setViewer(null);
                  setZoomed(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/15 bg-white/5 hover:bg-[#7A1324] font-mono text-[11px] uppercase tracking-wider transition-colors"
              >
                <X size={14} />
                <span className="hidden sm:inline">ESC</span>
              </button>
            </div>
          </div>

          {/* CENTER STAGE */}
          <div className="flex-1 relative flex items-center justify-center p-4 sm:p-10 overflow-auto">
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => {
                e.stopPropagation();
                prevImage();
              }}
              className="fixed left-2 sm:left-5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:bg-[#7A1324] bg-black/60 border border-white/15 transition-colors z-20"
            >
              <ChevronLeft size={24} />
            </button>

            <div
              className={`transition-transform duration-300 ${zoomed ? "scale-125 cursor-zoom-out" : "cursor-zoom-in"}`}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((z) => !z);
              }}
            >
              <SmartImage
                src={viewer}
                mode="lightbox"
                fit="contain"
                loading="eager"
                containerClassName="max-w-5xl max-h-[75dvh] bg-transparent"
                alt={`${currentTitle} — Exhibit ${viewerIndex + 1}`}
              />
            </div>

            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => {
                e.stopPropagation();
                nextImage();
              }}
              className="fixed right-2 sm:right-5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:bg-[#7A1324] bg-black/60 border border-white/15 transition-colors z-20"
            >
              <ChevronRight size={24} />
            </button>
          </div>

          {/* BOTTOM EDITORIAL CAPTION BAR */}
          <div
            className="px-4 sm:px-8 py-4 border-t border-white/10 bg-black/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-serif text-sm sm:text-base text-white/95">
              {currentTitle} &mdash; Frame {viewerIndex + 1}
            </p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-white/65 shrink-0">
              Photo: {currentMeta.credit} {currentMeta.date ? `• ${currentMeta.date}` : ""}
            </p>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
