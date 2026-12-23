import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import {
  Calendar,
  MapPin,
  Clock,
  X,
  Maximize2,
  ArrowRight,
  Link2,
  Check,
  CalendarPlus,
} from "lucide-react";
import {
  PUBLICATION,
  formatEventDateParts,
  cleanEditorialText,
  parseArticleBlocks,
} from "../utils/editorial";

const CATEGORY_PILLS = [
  { id: "all", label: "All Events" },
  { id: "academic", label: "Academic" },
  { id: "student-org", label: "Student Org" },
  { id: "sports", label: "Sports" },
  { id: "cultural", label: "Cultural" },
];

export default function Events() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewerImage, setViewerImage] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [eventFilter, setEventFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [copiedLink, setCopiedLink] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    setCopiedLink(false);
  }, [selectedItem]);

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

    let list = events;

    if (eventFilter === "upcoming") {
      list = list.filter((e) => !e.event_date || new Date(e.event_date) >= todayStart);
    } else if (eventFilter === "past") {
      list = list.filter((e) => e.event_date && new Date(e.event_date) < todayStart);
    }

    if (categoryFilter !== "all") {
      list = list.filter((e) => {
        const haystack = `${e.category || ""} ${e.title || ""} ${e.description || ""}`.toLowerCase();
        if (categoryFilter === "academic") {
          return /academic|lecture|seminar|symposium|colloquium|research|workshop|forum|exam|enrollment/.test(haystack);
        }
        if (categoryFilter === "student-org") {
          return /org|council|club|assembly|society|student|guild|recruitment|orientation/.test(haystack);
        }
        if (categoryFilter === "sports") {
          return /sport|intramural|athletic|tournament|game|varsity|match|championship|cup/.test(haystack);
        }
        if (categoryFilter === "cultural") {
          return /cultural|art|music|concert|festival|exhibit|theater|film|gallery|pageant/.test(haystack);
        }
        return true;
      });
    }

    return list;
  }, [events, eventFilter, categoryFilter]);

  const featuredEvent = filteredEvents.length > 0 ? filteredEvents[0] : null;
  const remainingEvents = filteredEvents.length > 1 ? filteredEvents.slice(1) : [];
  const visibleItems = showAll ? remainingEvents : remainingEvents.slice(0, 6);

  const selectedBlocks = useMemo(() => {
    if (!selectedItem) return [];
    return parseArticleBlocks(selectedItem.description || "");
  }, [selectedItem]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1324] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full flex flex-col relative">
        {/* EDITORIAL MASTHEAD & FILTER BAR */}
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 mb-8 shadow-sm flex flex-col gap-6 shrink-0">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] mb-2">
                Campus Pulse &amp; Activities &bull; {PUBLICATION.institution}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15] text-[#1A1A1A] dark:text-[#EAEAEA]">
                Campus Events
              </h1>
              <p className="mt-2 font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] max-w-2xl">
                Official calendar of academic symposia, student organization assemblies, athletics, and cultural gatherings.
              </p>
            </div>

            {/* Upcoming vs. Past Toggle */}
            <div className="inline-flex border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] shrink-0 self-start md:self-auto">
              {[
                { id: "all", label: "All" },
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
                  className={`px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                    eventFilter === tab.id
                      ? "bg-[#7A1324] text-white font-bold"
                      : "text-[#76726B] dark:text-[#A3A3A3] hover:text-[#1A1A1A] dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter events by category">
              {CATEGORY_PILLS.map((pill) => {
                const active = categoryFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setCategoryFilter(pill.id);
                      setShowAll(false);
                    }}
                    className={`px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                      active
                        ? "bg-[#1A1A1A] dark:bg-[#EAEAEA] text-white dark:text-[#121212] border-[#1A1A1A] dark:border-[#EAEAEA] font-bold"
                        : "bg-white dark:bg-[#1E1E1E] text-[#76726B] dark:text-[#A3A3A3] border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324] dark:hover:border-[#E06C75] hover:text-[#1A1A1A] dark:hover:text-white"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <span className="font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3]">
              {filteredEvents.length} {filteredEvents.length === 1 ? "Event" : "Events"} Listed
            </span>
          </div>
        </header>

        {loading ? (
          <div className="space-y-8 animate-pulse">
            <div className="h-80 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-56 bg-neutral-200 dark:bg-neutral-800 border border-[#E5E2DC] dark:border-[#2A2A2A]" />
              ))}
            </div>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-center py-20 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] flex-1">
            <p className="font-serif italic text-[#76726B] dark:text-[#A3A3A3] text-lg">
              No {eventFilter === "all" ? "" : `${eventFilter} `}campus events matched this filter.
            </p>
          </div>
        ) : (
          <div className="flex flex-col w-full pb-10">
            {/* FEATURED HIGHLIGHT EVENT (TWO-COLUMN SPLIT) */}
            {featuredEvent && (() => {
              const featDate = formatEventDateParts(featuredEvent.event_date);
              return (
                <section
                  aria-label="Featured event"
                  className="mb-10 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] grid grid-cols-1 lg:grid-cols-12 overflow-hidden group"
                >
                  <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E5E2DC] dark:border-[#2A2A2A] relative bg-[#1A1A1A]">
                    {featuredEvent.image_url ? (
                      <div
                        className="w-full h-full min-h-[260px] aspect-[16/10] lg:aspect-auto relative cursor-pointer overflow-hidden"
                        onClick={() => setViewerImage(featuredEvent.image_url)}
                      >
                        <SmartImage
                          src={featuredEvent.image_url}
                          alt={featuredEvent.title}
                          mode="card"
                          fit="cover"
                          containerClassName="w-full h-full bg-[#1A1A1A]"
                          className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                          fallbackLabel="Featured Campus Event"
                          fallbackIcon={Calendar}
                        />
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Maximize2 className="text-white" size={24} />
                        </div>
                      </div>
                    ) : (
                      <div
                        className="w-full h-full min-h-[260px] bg-[#FAF9F6] dark:bg-[#181818] flex flex-col items-center justify-center p-10 text-center cursor-pointer"
                        onClick={() => setSelectedItem(featuredEvent)}
                      >
                        <Calendar size={34} className="text-[#7A1324]/50 mb-3" />
                        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324]/75">
                          Featured Campus Event
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-4 border-b border-[#E5E2DC] dark:border-[#2A2A2A]">
                        <span className="bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1">
                          Featured Event
                        </span>
                        <span className="font-mono text-xs font-bold uppercase tracking-wider tabular-nums text-[#7A1324] dark:text-[#E06C75]">
                          {featDate.monthShort} {featDate.day}
                        </span>
                      </div>

                      <h2
                        onClick={() => setSelectedItem(featuredEvent)}
                        className="text-2xl sm:text-3xl font-serif font-bold tracking-tight leading-[1.15] text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1324] dark:hover:text-[#E06C75] transition-colors cursor-pointer mb-4"
                      >
                        {featuredEvent.title}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3] mb-4">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock size={12} className="text-[#7A1324] dark:text-[#E06C75]" />
                          {featuredEvent.event_time || "Time TBA"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={12} className="text-[#7A1324] dark:text-[#E06C75]" />
                          {featuredEvent.location || "Campus TBA"}
                        </span>
                      </div>

                      <p className="font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed line-clamp-4">
                        {cleanEditorialText(featuredEvent.description)}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#E5E2DC] dark:border-[#2A2A2A] flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3]">
                        {featDate.full}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedItem(featuredEvent)}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                      >
                        Read Full Details <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* 2-COLUMN AGENDA FEED */}
            {remainingEvents.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 w-full">
                {visibleItems.map((item) => {
                  const dateParts = formatEventDateParts(item.event_date);
                  return (
                    <article
                      key={item.id}
                      className="border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] hover:border-[#7A1324] dark:hover:border-[#E06C75] flex flex-col transition-colors group overflow-hidden"
                    >
                      {item.image_url && (
                        <div
                          className="w-full aspect-[16/9] border-b border-[#E5E2DC] dark:border-[#2A2A2A] relative cursor-pointer bg-[#1A1A1A] overflow-hidden shrink-0"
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
                      )}

                      <div className="p-5 sm:p-6 flex flex-col flex-1">
                        <div className="flex items-start gap-4 mb-4 pb-4 border-b border-[#E5E2DC] dark:border-[#2A2A2A]">
                          {/* Editorial Calendar Date Block */}
                          <div className="min-w-[60px] px-3 py-2.5 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6] dark:bg-[#181818] flex flex-col items-center justify-center shrink-0 text-center">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75]">
                              {dateParts.monthShort}
                            </span>
                            <span className="font-serif text-2xl font-black leading-none tabular-nums text-[#1A1A1A] dark:text-[#EAEAEA] mt-0.5">
                              {dateParts.day}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <h2
                              className="text-xl font-serif font-bold tracking-tight leading-snug text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] transition-colors line-clamp-2 cursor-pointer"
                              title="Click to read full event details"
                              onClick={() => setSelectedItem(item)}
                            >
                              {item.title}
                            </h2>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-wider tabular-nums text-[#76726B] dark:text-[#A3A3A3] mt-2">
                              <span className="inline-flex items-center gap-1">
                                <Clock size={11} className="text-[#7A1324] dark:text-[#E06C75]" />
                                {item.event_time || "Time TBA"}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin size={11} className="text-[#7A1324] dark:text-[#E06C75]" />
                                {item.location || "Campus TBA"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <p className="font-sans text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed flex-1 line-clamp-3">
                          {cleanEditorialText(item.description)}
                        </p>

                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="mt-4 self-start inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                        >
                          Read Full Details <ArrowRight size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {remainingEvents.length > 6 && (
              <div className="flex justify-center mt-12">
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  className="px-7 py-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] text-[#7A1324] dark:text-[#E06C75] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#7A1324] hover:text-white hover:border-[#7A1324] transition-colors"
                >
                  {showAll ? "Show Fewer Events" : `View All ${filteredEvents.length} Events`}
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* EVENT READING MODAL — READ FULL DETAILS */}
      {selectedItem && (() => {
        const eventDateParts = formatEventDateParts(selectedItem.event_date);
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const eventDateObj = selectedItem.event_date ? new Date(selectedItem.event_date) : null;
        if (eventDateObj) eventDateObj.setHours(0, 0, 0, 0);
        const statusLabel = !eventDateObj
          ? "Upcoming"
          : eventDateObj.getTime() === todayStart.getTime()
            ? "Ongoing"
            : eventDateObj > todayStart
              ? "Upcoming"
              : "Completed";

        const handleCopyEventLink = async () => {
          const url = `${window.location.origin}/events?id=${selectedItem.id}`;
          try {
            await navigator.clipboard.writeText(url);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2000);
          } catch {
            // Clipboard fallback ignored if blocked
          }
        };

        const handleAddToCalendar = () => {
          const dt = selectedItem.event_date ? new Date(selectedItem.event_date) : new Date();
          const pad = (n) => String(n).padStart(2, "0");
          const ymd = `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}`;
          const ics = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//The Binary Bulletin//Campus Events//EN",
            "BEGIN:VEVENT",
            `UID:event-${selectedItem.id}@binarybulletin`,
            `DTSTART;VALUE=DATE:${ymd}`,
            `SUMMARY:${(selectedItem.title || "Campus Event").replace(/\n/g, " ")}`,
            `LOCATION:${(selectedItem.location || "Campus TBA").replace(/\n/g, " ")}`,
            `DESCRIPTION:${cleanEditorialText(selectedItem.description || "").slice(0, 400).replace(/\n/g, " ")}`,
            "END:VEVENT",
            "END:VCALENDAR",
          ].join("\r\n");
          const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
          const href = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = href;
          link.download = `event-${selectedItem.id}.ics`;
          link.click();
          URL.revokeObjectURL(href);
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
            onClick={() => setSelectedItem(null)}
          >
            <div
              className="bg-[#FAF9F6] dark:bg-[#18181B] w-[95vw] max-w-5xl max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5E2DC] dark:border-neutral-800 border-t-4 border-t-[#7A1324] relative flex flex-col custom-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky Top Close Bar */}
              <div className="sticky top-0 z-10 bg-[#FAF9F6]/95 dark:bg-[#18181B]/95 backdrop-blur border-b border-[#E5E2DC] dark:border-neutral-800 px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] inline-flex items-center gap-1.5 truncate">
                  <Calendar size={12} className="shrink-0" />
                  Official Event Brief &bull; {eventDateParts.full}
                </span>
                <button
                  type="button"
                  aria-label="Close event modal"
                  onClick={() => setSelectedItem(null)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center bg-white dark:bg-[#1E1E1E] text-[#1A1A1A] dark:text-[#EAEAEA] border border-[#E5E2DC] dark:border-neutral-800 hover:border-[#7A1324] hover:text-[#7A1324] transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Full-Width Editorial Title & 4-Cell Logistics Header */}
              <div className="p-5 sm:p-8 lg:p-10 pb-0 sm:pb-0 lg:pb-0">
                <div className="border-b border-[#E5E2DC] dark:border-neutral-800 pb-6 mb-6">
                  <div className="flex flex-wrap items-center gap-2 mb-3 font-mono text-[10px] font-bold uppercase tracking-wider">
                    <span className="bg-[#7A1324] text-white px-2.5 py-0.5">
                      {selectedItem.category || "Campus Event"}
                    </span>
                    <span className="px-2.5 py-0.5 border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] text-[#1A1A1A] dark:text-[#EAEAEA]">
                      {statusLabel}
                    </span>
                  </div>

                  <h2 className="text-2xl sm:text-4xl font-serif font-black tracking-tight leading-tight text-[#1A1A1A] dark:text-[#EAEAEA] break-words">
                    {selectedItem.title}
                  </h2>

                  {/* 4-Cell Structured Logistics Strip */}
                  <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-[11px] uppercase tracking-wider tabular-nums">
                    <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                      <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                        Date
                      </span>
                      <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {eventDateParts.full}
                      </span>
                    </div>
                    <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                      <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                        Time
                      </span>
                      <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {selectedItem.event_time || "Time TBA"}
                      </span>
                    </div>
                    <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                      <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                        Venue / Location
                      </span>
                      <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {selectedItem.location || "Campus TBA"}
                      </span>
                    </div>
                    <div className="p-3 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800">
                      <span className="block text-[10px] text-[#76726B] dark:text-[#A3A3A3] mb-0.5">
                        Organizing Body
                      </span>
                      <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {selectedItem.organizer || PUBLICATION.institution}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Balanced Two-Column Content Body */}
              {(() => {
                const renderBlock = (block, i, withDropCap = false) => {
                  if (block.type === "heading") {
                    return (
                      <h3
                        key={i}
                        className="text-lg sm:text-xl font-serif font-bold text-[#1A1A1A] dark:text-[#EAEAEA] pt-2 border-l-2 border-[#7A1324] pl-3"
                      >
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === "bullet") {
                    return (
                      <div key={i} className="flex items-start gap-3 pl-2">
                        <span className="mt-2.5 w-1.5 h-1.5 bg-[#7A1324] shrink-0 rounded-full" />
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

                return (
                  <div className="px-5 sm:px-8 lg:px-10 pb-6 sm:pb-8 lg:pb-10">
                    {hasImg ? (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                        {/* Left Column: Auto-Fit Poster + Opening Paragraphs */}
                        <div className="md:col-span-5 space-y-5">
                          <figure className="flex flex-col">
                            <div
                              onClick={() => setViewerImage(selectedItem.image_url)}
                              className="bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-neutral-800 flex items-center justify-center overflow-hidden cursor-zoom-in group"
                            >
                              <img
                                src={selectedItem.image_url}
                                alt={selectedItem.title}
                                className="w-full h-auto max-h-[55vh] object-contain group-hover:scale-[1.01] transition-transform duration-200"
                              />
                            </div>
                            <figcaption className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] flex items-center justify-between gap-2">
                              <span>{selectedItem.organizer || PUBLICATION.institution}</span>
                              <span>Click poster to enlarge</span>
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

                          <div className="mt-8 pt-6 border-t border-[#E5E2DC] dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <button
                                type="button"
                                onClick={handleCopyEventLink}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition-colors"
                              >
                                {copiedLink ? <Check size={13} className="text-[#7A1324]" /> : <Link2 size={13} />}
                                {copiedLink ? "Link Copied" : "Copy Event Link"}
                              </button>
                              <button
                                type="button"
                                onClick={handleAddToCalendar}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition-colors"
                              >
                                <CalendarPlus size={13} />
                                Add to Calendar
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
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="columns-1 md:columns-2 md:gap-10 md:[column-rule:1px_solid_#E5E2DC] dark:md:[column-rule:1px_solid_#262626] font-sans text-[#2A2A2A] dark:text-[#D4D4D4] text-base sm:text-[17px] leading-[1.75] space-y-4">
                          {selectedBlocks.map((b, i) => renderBlock(b, i, i === firstRightParaIdx))}
                        </div>

                        <div className="mt-8 pt-6 border-t border-[#E5E2DC] dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={handleCopyEventLink}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition-colors"
                            >
                              {copiedLink ? <Check size={13} className="text-[#7A1324]" /> : <Link2 size={13} />}
                              {copiedLink ? "Link Copied" : "Copy Event Link"}
                            </button>
                            <button
                              type="button"
                              onClick={handleAddToCalendar}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition-colors"
                            >
                              <CalendarPlus size={13} />
                              Add to Calendar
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
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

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
            className="absolute top-6 right-6 p-2 text-white hover:text-[#E06C75] transition-colors z-10"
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
              containerClassName="border border-[#2A2A2A] shadow-2xl bg-[#121212]"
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
