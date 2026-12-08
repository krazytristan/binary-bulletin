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
  const [eventFilter, setEventFilter] = useState("all");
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

  const filteredEvents = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    if (eventFilter === "upcoming") {
      return events.filter((e) => !e.event_date || new Date(e.event_date) >= todayStart);
    }
    if (eventFilter === "past") {
      return events.filter((e) => e.event_date && new Date(e.event_date) < todayStart);
    }
    return events;
  }, [events, eventFilter]);

  const visibleItems = showAll ? filteredEvents : filteredEvents.slice(0, 6);

  const selectedBlocks = useMemo(() => {
    if (!selectedItem) return [];
    return parseArticleBlocks(selectedItem.description || "");
  }, [selectedItem]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 flex-1 w-full flex flex-col relative">
        <header className="mb-10 border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-6 sm:pb-8 flex flex-col md:flex-row md:items-end justify-between gap-4 shrink-0">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] mb-2">
              {PUBLICATION.institution} &bull; Official Calendar
            </p>
            <h1 className="text-4xl md:text-6xl font-serif font-black tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
              Campus Events
            </h1>
          </div>

          <div className="inline-flex border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] shrink-0">
            {[
              { id: "all", label: "All Events" },
              { id: "upcoming", label: "Upcoming" },
              { id: "past", label: "Past" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setEventFilter(tab.id);
                  setShowAll(false);
                }}
                className={`px-3.5 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                  eventFilter === tab.id
                    ? "bg-[#7A1324] text-white font-bold"
                    : "text-[#76726B] dark:text-[#A3A3A3] hover:text-[#1A1A1A] dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
            ))}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-center py-20 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] flex-1">
            <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
              No {eventFilter === "all" ? "" : eventFilter} campus events found.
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
                    className="border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] dark:hover:border-[#E06C75] flex flex-col transition-colors group overflow-hidden"
                  >
                    {/* Image Top */}
                    {item.image_url ? (
                      <div
                        className="w-full aspect-[16/10] border-b border-[#E5E2DC] dark:border-[#2A2A2A] relative cursor-pointer bg-[#1A1A1A] overflow-hidden shrink-0"
                        onClick={() => setViewerImage(item.image_url)}
                      >
                        <SmartImage
                          src={item.image_url}
                          alt={item.title}
                          mode="card"
                          fit="cover"
                          containerClassName="w-full h-full bg-[#1A1A1A]"
                          className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                          fallbackLabel="Campus Event"
                          fallbackIcon={Calendar}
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
                        <Calendar size={28} className="text-[#7A1324]/50 mb-2" />
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]/70">
                          Campus Event
                        </p>
                      </div>
                    )}

                    {/* Content Bottom */}
                    <div className="p-5 flex flex-col flex-1">
                      <div className="flex items-start gap-3.5 mb-4 pb-4 border-b border-[#E5E2DC] dark:border-[#2A2A2A]">
                        <div className="w-12 h-12 bg-[#7A1324] text-white flex flex-col items-center justify-center shrink-0">
                          <span className="font-mono text-[9px] font-bold uppercase">{dateParts.monthShort}</span>
                          <span className="font-serif text-lg font-black leading-none">{dateParts.day}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <h2
                            className="text-lg font-serif font-bold tracking-tight leading-snug text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors line-clamp-2 cursor-pointer"
                            title="Click to read full event details"
                            onClick={() => setSelectedItem(item)}
                          >
                            {item.title}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] mt-1.5">
                            <span className="flex items-center gap-1">
                              <Clock size={11} /> {item.event_time || "Time TBA"}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin size={11} /> {item.location || "Campus TBA"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed flex-1 line-clamp-3">
                        {cleanEditorialText(item.description)}
                      </p>

                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="mt-4 self-start font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                      >
                        Read Full Details &rarr;
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {filteredEvents.length > 6 && (
              <div className="flex justify-center mt-12">
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  className="px-8 py-3 glass-panel rounded-xl text-[#7A1424] text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] hover:text-white hover:border-red-900 transition-all shadow-[4px_4px_0px_0px_rgba(122,20,36,1)] hover:shadow-[4px_4px_0px_0px_rgba(127,29,29,1)]"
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
            className="bg-transparent w-full max-w-4xl max-h-[94dvh] sm:max-h-[90dvh] overflow-y-auto shadow-2xl border-t-4 sm:border-4 border-[#20232A] relative flex flex-col custom-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-widest text-white bg-[#7A1424] px-2.5 py-1 border border-[#5B0E1A] inline-flex items-center gap-1.5 truncate">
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
