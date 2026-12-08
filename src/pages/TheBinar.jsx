import { useEffect, useState, useMemo } from "react";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import { Search, X, Play, Film } from "lucide-react";
import {
  PUBLICATION,
  formatDate,
  isYouTubeUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "../utils/editorial";

export default function TheBinar() {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    document.title = `The Binary Online | ${PUBLICATION.name}`;
    fetchVideos();
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") setViewer(null);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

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
    if (!term) return videos;
    return videos.filter(
      (v) =>
        v.title?.toLowerCase().includes(term) ||
        v.excerpt?.toLowerCase().includes(term)
    );
  }, [videos, search]);

  const heroVideo = !search.trim() && filteredVideos.length > 0 ? filteredVideos[0] : null;
  const gridVideos = heroVideo ? filteredVideos.slice(1) : filteredVideos;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 flex-1 w-full space-y-10">
        <header className="border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-6 sm:pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] mb-2">
              Campus Broadcast &amp; Multimedia
            </p>
            <h1 className="text-4xl md:text-6xl font-serif font-black tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
              The Binar Online
            </h1>
          </div>

          <div className="relative w-full md:w-72 group">
            <Search
              className="absolute left-0 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] group-focus-within:text-[#7A1324] transition-colors"
              size={16}
            />
            <input
              type="text"
              aria-label="Search video reports"
              placeholder="Search broadcasts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent border-b-2 border-[#E5E2DC] dark:border-[#2A2A2A] py-2 pl-6 pr-4 text-sm font-serif text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B] outline-none focus:border-[#7A1324] transition-colors"
            />
          </div>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-80 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
            ))}
          </div>
        ) : (
          <div className="space-y-10">
            {/* HERO SPOTLIGHT */}
            {heroVideo && (
              <section className="bg-[#121212] text-[#EAEAEA] border border-[#2A2A2A] grid grid-cols-1 lg:grid-cols-12 overflow-hidden group">
                <div
                  className="lg:col-span-7 aspect-video relative overflow-hidden bg-black cursor-pointer"
                  onClick={() => setViewer(heroVideo)}
                >
                  {isYouTubeUrl(heroVideo.video_url) ? (
                    <SmartImage
                      src={getYouTubeThumbnailUrl(heroVideo.video_url)}
                      mode="thumbnail"
                      fit="cover"
                      containerClassName="w-full h-full"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                      alt={heroVideo.title}
                      fallbackLabel="Broadcast"
                      fallbackIcon={Film}
                    />
                  ) : heroVideo.video_url ? (
                    <video src={heroVideo.video_url} className="w-full h-full object-cover opacity-85" muted />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-500">
                      <Film size={40} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/35 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                    <div className="bg-[#7A1324] p-4 rounded-full text-white group-hover:scale-105 transition-transform">
                      <Play fill="currentColor" size={24} />
                    </div>
                  </div>
                </div>
                <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-wider">
                      <span className="bg-[#7A1324] text-white px-2.5 py-0.5 font-bold">Featured Episode</span>
                      <span className="text-[#A3A3A3]">{formatDate(heroVideo.created_at)}</span>
                    </div>
                    <h2
                      onClick={() => setViewer(heroVideo)}
                      className="font-serif font-black tracking-tight text-2xl sm:text-3xl text-white hover:text-[#E06C75] transition-colors cursor-pointer leading-snug"
                    >
                      {heroVideo.title}
                    </h2>
                    {heroVideo.excerpt && (
                      <p className="text-sm text-[#B5B5B5] leading-relaxed line-clamp-3">
                        {heroVideo.excerpt}
                      </p>
                    )}
                  </div>
                  <div className="pt-4 border-t border-[#2A2A2A] flex items-center justify-between gap-3">
                    <span className="font-mono text-[11px] text-[#A3A3A3]">
                      {heroVideo.author_name || "Multimedia Desk"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewer(heroVideo)}
                      className="px-4 py-2 bg-[#7A1324] hover:bg-[#A52A36] text-white font-mono text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      Watch Broadcast &rarr;
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* ARCHIVE GRID */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {gridVideos.map((v) => {
                const ytThumb = isYouTubeUrl(v.video_url)
                  ? getYouTubeThumbnailUrl(v.video_url)
                  : "";
                return (
                  <article
                    key={v.id}
                    className="group flex flex-col border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] dark:hover:border-[#E06C75] transition-colors"
                  >
                    <div
                      className="aspect-video relative overflow-hidden bg-black cursor-pointer border-b border-[#E5E2DC] dark:border-[#2A2A2A]"
                      onClick={() => setViewer(v)}
                    >
                      {ytThumb ? (
                        <SmartImage
                          src={ytThumb}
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
                      <div className="absolute inset-0 bg-black/30 group-hover:bg-black/15 transition-colors flex items-center justify-center">
                        <div className="bg-[#7A1324] p-3.5 rounded-full text-white group-hover:scale-105 transition-transform">
                          <Play fill="currentColor" size={20} />
                        </div>
                      </div>
                    </div>

                    <div className="p-5 flex-1 flex flex-col">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] mb-2 block">
                        {formatDate(v.created_at)}
                      </span>
                      <h2
                        className="text-xl font-serif font-bold tracking-tight leading-snug mb-2.5 group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors cursor-pointer text-[#1A1A1A] dark:text-[#EAEAEA]"
                        onClick={() => setViewer(v)}
                      >
                        {v.title}
                      </h2>
                      {v.excerpt && (
                        <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] line-clamp-2 mb-4 flex-1 leading-relaxed">
                          {v.excerpt}
                        </p>
                      )}
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] border-t border-[#E5E2DC] dark:border-[#2A2A2A] pt-3 mt-auto">
                        {v.author_name || "Multimedia Desk"}
                      </div>
                    </div>
                  </article>
                );
              })}

              {filteredVideos.length === 0 && (
                <div className="col-span-full text-center py-20 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E]">
                  <Film size={32} className="mx-auto text-[#76726B] mb-3" />
                  <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
                    No video broadcasts have been published yet.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* VIDEO LIGHTBOX */}
      {viewer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#20232A]/95 backdrop-blur-md"
          onClick={() => setViewer(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[92dvh] overflow-y-auto bg-white border-2 border-[#7A1424] shadow-[4px_4px_0px_0px_rgba(251,191,36,1)] sm:shadow-[8px_8px_0px_0px_rgba(251,191,36,1)] relative flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-[#20232A] text-white px-4 py-2.5 flex items-center justify-between gap-3 border-b border-[#7A1424]">
              <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300 truncate">
                The Binary Online
              </span>
              <button
                type="button"
                aria-label="Close video player"
                onClick={() => setViewer(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white hover:text-[#A52A36] transition-colors shrink-0"
              >
                <X size={22} />
              </button>
            </div>

            <div className="aspect-video bg-black w-full border-b border-[#7A1424] shrink-0">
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

            <div className="p-6 md:p-8">
              <h2 className="text-2xl md:text-3xl font-serif font-black tracking-tight mb-3 text-[#7A1424]">
                {viewer.title}
              </h2>
              <div className="flex flex-wrap gap-3 text-xs font-bold uppercase tracking-wider text-gray-500 mb-5">
                <span className="text-[#7A1424]">
                  Produced by {viewer.author_name || "Multimedia Desk"}
                </span>
                <span>&bull;</span>
                <span className="text-amber-800">{formatDate(viewer.created_at)}</span>
              </div>
              {(viewer.content || viewer.excerpt) && (
                <p className="font-serif text-gray-700 leading-relaxed text-base md:text-lg whitespace-pre-line">
                  {viewer.content || viewer.excerpt}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
