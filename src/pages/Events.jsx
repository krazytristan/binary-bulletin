import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import { Calendar, MapPin, Clock, X, Maximize2 } from "lucide-react";
import {
  PUBLICATION,
  formatEventDateParts,
  cleanEditorialText,
  parseArticleBlocks,
} from "../utils/editorial";

export default function Events() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewerImage, setViewerImage] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    document.title = `Campus Events | ${PUBLICATION.name}`;
    fetchEvents();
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

  const fetchEvents = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .order("event_date", { ascending: true });

    if (!error && data) {
      setEvents(data);
    }
    setLoading(false);
  };

  // Support deep linking via ?id= from Home or Navbar search
  useEffect(() => {
    const targetId = searchParams.get("id");
    if (targetId && events.length > 0) {
      const match = events.find((e) => String(e.id) === String(targetId));
      if (match) {
        setSelectedItem(match);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, events, setSearchParams]);

  const visibleItems = showAll ? events : events.slice(0, 6);

  const selectedBlocks = useMemo(() => {
    if (!selectedItem) return [];
    return parseArticleBlocks(selectedItem.description || "");
  }, [selectedItem]);

  return (
    <div className="min-h-screen bg-[#F5F3EF] text-[#111827] font-sans antialiased selection:bg-[#7A1424] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-12 flex-1 w-full flex flex-col relative">
        <header className="mb-12 border-b-[3px] border-[#20232A] pb-8 text-center shrink-0">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7A1424] mb-3">
            {PUBLICATION.institution} &bull; Official Calendar
          </p>
          <h1 className="text-4xl md:text-7xl font-serif font-black uppercase tracking-tighter text-[#7A1424]">
            Campus Events
          </h1>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 bg-gray-200 border border-gray-300" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-20 border border-gray-300 bg-white flex-1">
            <p className="font-serif italic text-gray-500 text-lg">
              No campus events are currently scheduled.
            </p>
          </div>
        ) : (
          <div className="flex flex-col w-full pb-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 w-full">
              {visibleItems.map((item) => {
                const dateParts = formatEventDateParts(item.event_date);
                return (
                  <article
                    key={item.id}
                    className="bg-white border-2 border-[#20232A] shadow-[4px_4px_0px_0px_rgba(122,20,36,1)] hover:shadow-[6px_6px_0px_0px_rgba(122,20,36,1)] flex flex-col transition-all group overflow-hidden"
                  >
                    {/* Image Top */}
                    {item.image_url ? (
                      <div
                        className="w-full h-48 sm:h-56 border-b-2 border-[#20232A] relative cursor-pointer bg-gray-100 overflow-hidden shrink-0"
                        onClick={() => setViewerImage(item.image_url)}
                      >
                        <SmartImage
                          src={item.image_url}
                          alt={item.title}
                          mode="card"
                          fit="auto"
                          containerClassName="w-full h-full"
                          className="group-hover:scale-105 transition-all duration-700"
                          fallbackLabel="Campus Event"
                          fallbackIcon={Calendar}
                        />
                        <div className="absolute inset-0 bg-[#7A1424]/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Maximize2 className="text-[#A52A36] drop-shadow-md" size={24} />
                        </div>
                      </div>
                    ) : (
                      <div
                        className="w-full h-48 sm:h-56 bg-blue-50/70 flex flex-col items-center justify-center border-b-2 border-[#20232A] p-8 text-center shrink-0 cursor-pointer"
                        onClick={() => setSelectedItem(item)}
                      >
                        <Calendar size={28} className="text-[#7A1424]/40 mb-2" />
                        <p className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424]/60">
                          Campus Event
                        </p>
                      </div>
                    )}

                    {/* Content Bottom */}
                    <div className="p-6 flex flex-col flex-1 bg-white">
                      <div className="flex flex-col gap-3 mb-4 pb-4 border-b border-gray-200">
                        <div className="flex flex-col gap-2">
                          <span className="self-start text-[10px] font-bold uppercase tracking-widest text-[#20232A] bg-[#7A1424] px-2.5 py-1 border border-amber-500 inline-flex items-center gap-1.5">
                            <Calendar size={12} />
                            {dateParts.full}
                          </span>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold uppercase tracking-wider text-[#7A1424]">
                            <span className="flex items-center gap-1">
                              <Clock size={12} /> {item.event_time || "Time TBA"}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin size={12} /> {item.location || "Campus TBA"}
                            </span>
                          </div>
                        </div>
                        <h2
                          className="text-xl font-serif font-black tracking-tight leading-snug text-[#7A1424] group-hover:text-[#7A1424] transition-colors line-clamp-2 mt-1 cursor-pointer"
                          title="Click to read full event details"
                          onClick={() => setSelectedItem(item)}
                        >
                          {item.title}
                        </h2>
                      </div>

                      <p className="text-sm font-serif text-gray-700 leading-relaxed flex-1 line-clamp-4">
                        {cleanEditorialText(item.description)}
                      </p>

                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="mt-5 self-start text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:text-[#7A1424] transition-colors"
                      >
                        Read Full Details &rarr;
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {events.length > 6 && (
              <div className="flex justify-center mt-12">
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  className="px-8 py-3 bg-white border-2 border-[#20232A] text-[#7A1424] text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] hover:text-white hover:border-red-900 transition-all shadow-[4px_4px_0px_0px_rgba(122,20,36,1)] hover:shadow-[4px_4px_0px_0px_rgba(127,29,29,1)]"
                >
                  {showAll ? "Show Fewer Events" : `View All ${events.length} Events`}
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* EVENT READING MODAL */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#7A1424]/80 backdrop-blur-sm p-0 sm:p-4 md:p-10"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-[#F5F3EF] w-full max-w-4xl max-h-[94dvh] sm:max-h-[90dvh] overflow-y-auto shadow-2xl border-t-4 sm:border-4 border-[#20232A] relative flex flex-col custom-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#20232A] bg-[#7A1424] px-2.5 py-1 border border-amber-500 inline-flex items-center gap-1.5 truncate">
                <Calendar size={12} className="shrink-0" />
                {formatEventDateParts(selectedItem.event_date).full}
              </span>
              <button
                type="button"
                aria-label="Close event modal"
                onClick={() => setSelectedItem(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-white text-[#7A1424] border-2 border-[#20232A] hover:bg-[#A52A36] hover:text-white hover:border-red-900 transition-colors shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-8 md:p-12 flex flex-col bg-white flex-1">
              <div className="flex flex-col gap-3 mb-6 pb-5 border-b-2 border-gray-200">
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-serif font-black tracking-tight leading-tight text-[#7A1424] break-words">
                  {selectedItem.title}
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#7A1424]">
                    <Clock size={13} /> {selectedItem.event_time || "Time TBA"}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#7A1424]">
                    <MapPin size={13} /> {selectedItem.location || "Campus TBA"}
                  </span>
                </div>
              </div>

              {selectedItem.image_url && (
                <figure className="mb-8">
                  <SmartImage
                    src={selectedItem.image_url}
                    alt={selectedItem.title}
                    mode="article"
                    fit="contain"
                    loading="eager"
                    onClick={() => setViewerImage(selectedItem.image_url)}
                    containerClassName="border border-gray-300"
                    className="max-h-[460px] cursor-zoom-in"
                  />
                  <figcaption className="mt-2 text-xs font-serif italic text-gray-500 text-right">
                    Event Banner &mdash; Click image to enlarge
                  </figcaption>
                </figure>
              )}

              <div className="max-w-none font-serif text-gray-800 text-base md:text-lg leading-relaxed space-y-4">
                {selectedBlocks.map((block, i) => {
                  if (block.type === "heading") {
                    return (
                      <h3
                        key={i}
                        className="text-lg md:text-xl font-serif font-bold text-[#7A1424] pt-3 border-l-4 border-[#7A1424] pl-3"
                      >
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === "bullet") {
                    return (
                      <div key={i} className="flex items-start gap-3 pl-2">
                        <span className="mt-2.5 w-1.5 h-1.5 bg-[#A52A36] shrink-0 rounded-full" />
                        <p>{block.text}</p>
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
            className="absolute top-6 right-6 p-2 text-white hover:text-[#A52A36] transition-colors z-10"
          >
            <X size={26} />
          </button>
          <div
            className="w-full max-w-6xl max-h-screen p-6 md:p-12 flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <SmartImage
              src={viewerImage}
              mode="lightbox"
              fit="contain"
              loading="eager"
              containerClassName="border-2 border-[#7A1424] shadow-2xl bg-white"
              alt="Event banner full view"
              showDimensionsBadge
            />
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
