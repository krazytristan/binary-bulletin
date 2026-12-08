import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import { Search, Maximize2, X, Bell } from "lucide-react";
import { PUBLICATION, formatDate, cleanEditorialText, parseArticleBlocks } from "../utils/editorial";

export default function Announcements() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewerImage, setViewerImage] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showAll, setShowAll] = useState(false);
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
    if (!term) return announcements;
    return announcements.filter(
      (a) =>
        a.title?.toLowerCase().includes(term) ||
        a.content?.toLowerCase().includes(term)
    );
  }, [search, announcements]);

  const visibleItems = showAll ? filtered : filtered.slice(0, 6);

  const selectedBlocks = useMemo(() => {
    if (!selectedItem) return [];
    return parseArticleBlocks(selectedItem.content);
  }, [selectedItem]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 flex-1 w-full flex flex-col relative">
        <header className="mb-10 border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-6 sm:pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6 shrink-0">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] mb-2">
              Official Campus Notices &amp; Advisories
            </p>
            <h1 className="text-4xl md:text-6xl font-serif font-black tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
              Announcements
            </h1>
          </div>

          <div className="relative w-full md:w-72 group">
            <Search
              className="absolute left-0 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] group-focus-within:text-[#7A1324] transition-colors"
              size={16}
            />
            <input
              type="text"
              aria-label="Search official announcements"
              placeholder="Search notices..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowAll(false);
              }}
              className="w-full bg-transparent border-b-2 border-[#E5E2DC] dark:border-[#2A2A2A] py-2 pl-6 pr-4 text-sm font-serif text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] outline-none focus:border-[#7A1324] transition-colors"
            />
          </div>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] flex-1">
            <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
              No campus announcements matched your search.
            </p>
          </div>
        ) : (
          <div className="flex flex-col w-full pb-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 w-full">
              {visibleItems.map((item, idx) => (
                <article
                  key={item.id}
                  className={`bg-white dark:bg-[#1E1E1E] border ${
                    idx === 0 && !search.trim()
                      ? "border-[#7A1324] dark:border-[#E06C75]"
                      : "border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324] dark:hover:border-[#E06C75]"
                  } flex flex-col transition-colors group overflow-hidden`}
                >
                  {/* Image Top */}
                  {item.image_url ? (
                    <div
                      className="w-full aspect-[16/10] border-b border-[#E5E2DC] dark:border-[#2A2A2A] relative cursor-pointer bg-[#1A1A1A] overflow-hidden shrink-0"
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
                  ) : (
                    <div
                      className="w-full aspect-[16/10] bg-[#FAF9F6] dark:bg-[#181818] flex flex-col items-center justify-center border-b border-[#E5E2DC] dark:border-[#2A2A2A] p-8 text-center shrink-0 cursor-pointer"
                      onClick={() => setSelectedItem(item)}
                    >
                      <Bell size={28} className="text-[#7A1324]/50 mb-2" />
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]/70">
                        Official Campus Advisory
                      </p>
                    </div>
                  )}

                  {/* Content Bottom */}
                  <div className="p-5 flex flex-col flex-1">
                    <div className="flex flex-col gap-2.5 mb-3.5 pb-3.5 border-b border-[#E5E2DC] dark:border-[#2A2A2A]">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                        <span className="bg-[#7A1324] text-white px-2.5 py-0.5 font-bold">
                          {idx === 0 && !search.trim() ? "Latest Advisory" : "Campus Notice"}
                        </span>
                        <span className="text-[#76726B] dark:text-[#A3A3A3]">
                          {formatDate(item.created_at)}
                        </span>
                      </div>
                      <h2
                        className="text-xl font-serif font-bold tracking-tight leading-snug text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors line-clamp-2 cursor-pointer"
                        title="Click to read full announcement"
                        onClick={() => setSelectedItem(item)}
                      >
                        {cleanEditorialText(item.title)}
                      </h2>
                    </div>
                    <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed flex-1 line-clamp-4">
                      {cleanEditorialText(item.content)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="mt-4 self-start font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                    >
                      Read Full Notice &rarr;
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {filtered.length > 6 && (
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

      {/* ANNOUNCEMENT READING MODAL */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#7A1424]/80 backdrop-blur-sm p-0 sm:p-4 md:p-10"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-transparent w-full max-w-4xl max-h-[94dvh] sm:max-h-[90dvh] overflow-y-auto shadow-2xl border-t-4 sm:border-4 border-[#20232A] relative flex flex-col custom-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-widest text-white bg-[#7A1424] px-2.5 py-1 border border-[#5B0E1A] truncate">
                {formatDate(selectedItem.created_at)}
              </span>
              <button
                type="button"
                aria-label="Close announcement modal"
                onClick={() => setSelectedItem(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-white text-[#7A1424] border-2 border-[#20232A] hover:bg-[#A52A36] hover:text-white hover:border-red-900 transition-colors shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-8 md:p-12 flex flex-col bg-white flex-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] mb-3">
                {PUBLICATION.institution}
              </p>

              <h2 className="text-2xl sm:text-3xl md:text-4xl font-serif font-black tracking-tight leading-tight text-[#7A1424] mb-6 pb-5 border-b-2 border-gray-200 break-words">
                {cleanEditorialText(selectedItem.title)}
              </h2>

              {selectedItem.image_url && (
                <figure className="mb-8">
                  <SmartImage
                    src={selectedItem.image_url}
                    alt={cleanEditorialText(selectedItem.title)}
                    mode="article"
                    fit="contain"
                    loading="eager"
                    onClick={() => setViewerImage(selectedItem.image_url)}
                    containerClassName="border border-gray-300"
                    className="max-h-[460px] cursor-zoom-in"
                  />
                  <figcaption className="mt-2 text-xs font-serif italic text-gray-500 text-right">
                    Official Notice Visual &mdash; Click image to enlarge
                  </figcaption>
                </figure>
              )}

              <div className="max-w-none font-serif text-gray-800 text-base md:text-lg leading-relaxed space-y-4">
                {selectedBlocks.map((block, i) => {
                  if (block.type === "heading") {
                    return (
                      <h3
                        key={i}
                        className="text-lg md:text-xl font-serif font-bold text-[#7A1424] pt-4 border-l-4 border-[#7A1424] pl-3"
                      >
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === "bullet") {
                    return (
                      <div key={i} className="flex items-start gap-3 pl-2">
                        <span className="mt-2.5 w-1.5 h-1.5 bg-[#A52A36] shrink-0 rounded-full" />
                        <p className="leading-relaxed">{block.text}</p>
                      </div>
                    );
                  }
                  return <p key={i}>{block.text}</p>;
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL SCREEN IMAGE VIEWER */}
      {viewerImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#20232A]/95 backdrop-blur-md"
          onClick={() => setViewerImage(null)}
        >
          <button
            type="button"
            aria-label="Close image viewer"
            onClick={() => setViewerImage(null)}
            className="absolute top-4 right-4 md:top-6 md:right-6 p-2 text-white hover:text-[#A52A36] transition-colors z-10"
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
              containerClassName="border-2 border-[#7A1424] shadow-2xl bg-white"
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
