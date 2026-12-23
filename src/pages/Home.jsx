import { useEffect, useState, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import PublicationEmblem3D from "../components/PublicationEmblem3D";
import { Link } from "react-router-dom";
import {
  Calendar,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Newspaper,
  Quote,
  Trophy,
  Camera,
  TrendingUp,
  Bell,
  Users,
  CheckCircle2,
  Zap,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import {
  PUBLICATION,
  formatDate,
  formatEventDateParts,
  estimateReadingTime,
  cleanEditorialText,
  isMetadataTagExcerpt,
  isPublishedPublicly,
  normalizeCategoryName,
} from "../utils/editorial";
import { checkTableExists } from "../utils/cmsService";
import { applyPageSeo } from "../utils/seo";

export default function Home() {
  const [articles, setArticles] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [events, setEvents] = useState([]);
  const [galleryAlbums, setGalleryAlbums] = useState([]);
  const [boardMembers, setBoardMembers] = useState([]);
  const [siteSettings, setSiteSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [subscribeError, setSubscribeError] = useState("");
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [artRes, annRes, evtRes, galRes, hasSettings, hasBoard] = await Promise.all([
        supabase.from("articles").select("*").order("created_at", { ascending: false }),
        supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(4),
        supabase.from("events").select("*").order("event_date", { ascending: true }).limit(4),
        supabase.from("gallery").select("*").order("created_at", { ascending: false }).limit(4),
        checkTableExists("site_settings"),
        checkTableExists("editorial_board_members"),
      ]);

      if (hasSettings) {
        const { data: settingsRow } = await supabase
          .from("site_settings")
          .select("*")
          .eq("id", "default")
          .maybeSingle();
        if (settingsRow) setSiteSettings(settingsRow);
      }

      if (hasBoard) {
        const { data: boardRows } = await supabase
          .from("editorial_board_members")
          .select("*")
          .eq("is_verified", true)
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .limit(6);
        setBoardMembers(boardRows || []);
      }

      const now = new Date();
      const publicArticles = (artRes.data || [])
        .filter((item) => isPublishedPublicly(item, now))
        .map((item) => ({
          ...item,
          category: normalizeCategoryName(item.category),
        }));

      setArticles(publicArticles);
      setAnnouncements(annRes.data || []);
      setEvents(evtRes.data || []);
      setGalleryAlbums(galRes.data || []);
    } catch (err) {
      console.error("Failed to fetch publication data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    applyPageSeo({
      title: "",
      description: `${PUBLICATION.name} — ${PUBLICATION.tagline}. Campus news, features, editorials, sports, photojournalism, and official announcements.`,
      type: "website",
    });
  }, [fetchData]);

  const handleSubscribe = async (e) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setSubscribeError("Please enter a valid email address.");
      return;
    }
    setSubscribeError("");
    try {
      const hasSubTable = await checkTableExists("newsletter_subscribers");
      if (hasSubTable) {
        await supabase
          .from("newsletter_subscribers")
          .upsert([{ email: trimmed, status: "active" }], { onConflict: "email" });
      }
    } catch {
      // Fall back to local persistence if table not yet migrated
    }
    localStorage.setItem("bulletin_subscriber_email", trimmed);
    setSubscribed(true);
    setEmail("");
  };

  // Editorial hierarchy & section partitioning
  const featuredStory = useMemo(() => {
    if (siteSettings?.featured_article_id) {
      const configured = articles.find((a) => a.id === siteSettings.featured_article_id);
      if (configured) return configured;
    }
    return articles.find((a) => a.is_featured) || articles[0] || null;
  }, [articles, siteSettings]);

  const topStories = useMemo(() => {
    return articles.filter((a) => a.id !== featuredStory?.id).slice(0, 4);
  }, [articles, featuredStory]);

  const breakingItems = useMemo(() => {
    const items = [];
    if (siteSettings?.breaking_news_enabled && siteSettings?.breaking_news_text) {
      items.push({
        id: "settings-breaking",
        text: siteSettings.breaking_news_text,
        link: siteSettings.breaking_news_link || "/news",
      });
    }
    articles
      .filter((a) => a.is_breaking)
      .slice(0, 4)
      .forEach((a) => {
        items.push({
          id: a.id,
          text: cleanEditorialText(a.title),
          link: `/article/${a.slug || a.id}`,
        });
      });
    return items;
  }, [articles, siteSettings]);

  const byCategories = useCallback(
    (names, limit = 4) => {
      const set = new Set(names.map((n) => n.toLowerCase()));
      return articles
        .filter((a) => set.has((a.category || "").toLowerCase()))
        .slice(0, limit);
    },
    [articles]
  );

  const campusNews = useMemo(() => byCategories(["News", "Campus News"], 4), [byCategories]);
  const featuresAndSpecials = useMemo(
    () => byCategories(["Feature", "Features", "Special Reports"], 4),
    [byCategories]
  );
  const opinionAndEditorial = useMemo(
    () => byCategories(["Editorial", "Opinion"], 4),
    [byCategories]
  );
  const sportsStories = useMemo(() => byCategories(["Sports"], 3), [byCategories]);
  const literaryWorks = useMemo(
    () => byCategories(["Literary", "The Binar"], 4),
    [byCategories]
  );

  const mostRead = useMemo(() => {
    return [...articles]
      .sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0))
      .slice(0, 5);
  }, [articles]);

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const articleLink = (a) => `/article/${a.slug || a.id}`;
  const cleanDeck = (a) => {
    if (a.subheadline) return cleanEditorialText(a.subheadline);
    if (a.excerpt && !isMetadataTagExcerpt(a.excerpt)) return cleanEditorialText(a.excerpt);
    return cleanEditorialText(a.content || "").slice(0, 145) + "...";
  };

  const flashSlides = useMemo(() => {
    if (articles.length > 0) {
      return articles.slice(0, 6).map((a) => ({
        id: a.id,
        title: cleanEditorialText(a.title),
        deck: cleanDeck(a),
        category: a.category || "News",
        date: formatDate(a.published_at || a.created_at),
        author: a.author_name || "Editorial Staff",
        image: a.image_url,
        link: `/article/${a.slug || a.id}`,
      }));
    }
    return announcements.slice(0, 4).map((ann) => ({
      id: ann.id,
      title: cleanEditorialText(ann.title),
      deck: cleanEditorialText(ann.content || "").slice(0, 145) + "...",
      category: "Official Advisory",
      date: formatDate(ann.created_at),
      author: "Campus Administration",
      image: ann.image_url,
      link: `/announcements?id=${ann.id}`,
    }));
  }, [articles, announcements]);

  useEffect(() => {
    if (carouselPaused || flashSlides.length <= 1) return;
    const timer = setInterval(() => {
      setCarouselIdx((prev) => (prev + 1) % flashSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [carouselPaused, flashSlides.length]);

  const activeSlide = flashSlides[carouselIdx % Math.max(1, flashSlides.length)] || null;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1424] selection:text-white flex flex-col">
      <Navbar />

      {/* MAINTENANCE BANNER IF ENABLED */}
      {siteSettings?.maintenance_mode && (
        <div className="bg-[#1A1A1A] dark:bg-[#1E1E1E] text-[#EAEAEA] text-center py-2.5 px-4 font-mono text-xs border-b border-[#E5E2DC] dark:border-[#2A2A2A]">
          {siteSettings.maintenance_message}
        </div>
      )}

      {/* BREAKING NEWS TICKER */}
      {breakingItems.length > 0 && (
        <div className="bg-[#1A1A1A] dark:bg-[#1E1E1E] text-[#EAEAEA] border-b border-[#E5E2DC] dark:border-[#2A2A2A] overflow-hidden">
          <div className="max-w-7xl mx-auto flex items-center">
            <div className="bg-[#7A1424] px-3 sm:px-4 py-2 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5 shrink-0 z-10">
              <Zap size={12} /> Breaking
            </div>
            <div className="overflow-hidden flex-1 py-2">
              <div className="animate-bb-ticker">
                {[...breakingItems, ...breakingItems].map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    to={item.link}
                    className="inline-flex items-center gap-3 px-6 text-xs font-medium text-[#EAEAEA]/90 hover:text-white whitespace-nowrap"
                  >
                    <span>{item.text}</span>
                    <span className="text-[#A52A36]">&bull;</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPACT EDITION DATELINE STRIP */}
      <div className="border-b border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6]/80 dark:bg-[#121212]/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] sm:text-xs uppercase tracking-wider text-[#55524C] dark:text-[#A3A3A3]">
          <span>{todayFormatted}</span>
          <span className="text-[#7A1324] dark:text-[#E06C75] font-bold">Digital Magazine Edition &bull; {PUBLICATION.location}</span>
          <div className="flex items-center gap-4">
            <Link to="/news" className="hover:text-[#7A1324] dark:hover:text-white underline-offset-4 hover:underline">
              Archives
            </Link>
            <Link to="/editorial-board" className="hover:text-[#7A1324] dark:hover:text-white underline-offset-4 hover:underline">
              Masthead
            </Link>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-14 flex-1 w-full">
        {loading ? (
          <div className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/80 dark:bg-[#18181B]/80 backdrop-blur-md p-16 text-center font-serif italic text-[#76726B] dark:text-[#A3A3A3]">
            Typesetting latest campus edition...
          </div>
        ) : (
          <>
            {/* 0. FLASH HEADLINES CAROUSEL */}
            {activeSlide && (
              <section
                aria-label="Flash Headlines Carousel"
                onMouseEnter={() => setCarouselPaused(true)}
                onMouseLeave={() => setCarouselPaused(false)}
                className="relative rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md overflow-hidden shadow-[0_8px_30px_-12px_rgba(15,23,42,0.08)]"
              >
                <div className="border-b border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6]/80 dark:bg-[#141416]/80 px-5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75]">
                    <Zap size={13} className="shrink-0" />
                    <span>Flash Headlines</span>
                    <span className="text-[#76726B] dark:text-[#A3A3A3] font-normal hidden sm:inline tabular-nums">
                      &bull; {carouselIdx + 1} / {flashSlides.length}
                    </span>
                  </div>
                  {flashSlides.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Previous headline"
                        onClick={() =>
                          setCarouselIdx((prev) => (prev - 1 + flashSlides.length) % flashSlides.length)
                        }
                        className="p-1.5 rounded-lg border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#18181B] text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Next headline"
                        onClick={() => setCarouselIdx((prev) => (prev + 1) % flashSlides.length)}
                        className="p-1.5 rounded-lg border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#18181B] text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] hover:text-[#7A1324] transition"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden">
                  {/* BLURRED + WHITE-FADED BACKGROUND IMAGE */}
                  {activeSlide.image && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                      <img
                        src={activeSlide.image}
                        alt=""
                        className="w-full h-full object-cover scale-110 blur-2xl opacity-50 dark:opacity-30 transition-all duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/85 to-white/45 dark:from-[#18181B]/95 dark:via-[#18181B]/85 dark:to-[#18181B]/55" />
                      <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-white/65 dark:from-[#18181B]/35 dark:to-[#18181B]/65" />
                    </div>
                  )}

                  <div className="relative z-10 md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-4 min-h-[220px] md:min-h-[270px]">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs uppercase tracking-wider">
                        <span className="rounded-full bg-[#7A1324] text-white px-3 py-0.5 text-[10px] font-bold">{activeSlide.category}</span>
                        <span className="text-[#76726B] dark:text-[#A3A3A3] text-[11px]">{activeSlide.date}</span>
                      </div>
                      <Link to={activeSlide.link} className="block group">
                        <h2 className="font-serif font-bold tracking-tight text-2xl sm:text-3xl text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] leading-tight transition line-clamp-2">
                          {activeSlide.title}
                        </h2>
                      </Link>
                      <p className="font-sans text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] line-clamp-2 leading-relaxed">
                        {activeSlide.deck}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5E2DC]/80 dark:border-[#2A2A2A]/80">
                      <span className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3]">
                        By <strong className="text-[#1A1A1A] dark:text-[#EAEAEA]">{activeSlide.author}</strong>
                      </span>
                      <Link
                        to={activeSlide.link}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
                      >
                        Read Dispatch <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>

                  <Link
                    to={activeSlide.link}
                    className="relative z-10 md:col-span-5 bg-white/40 dark:bg-[#141416]/50 backdrop-blur-sm aspect-[4/3] md:aspect-auto md:min-h-[270px] w-full block overflow-hidden border-t md:border-t-0 md:border-l border-[#E5E2DC]/80 dark:border-[#2A2A2A]/80 p-3 shrink-0 group"
                  >
                    {activeSlide.image ? (
                      <SmartImage
                        src={activeSlide.image}
                        alt={activeSlide.title}
                        mode="card"
                        fit="contain"
                        containerClassName="w-full h-full bg-transparent"
                        className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-300 drop-shadow-sm"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#18181B] rounded-lg text-white/80 p-6 text-center">
                        <Newspaper size={34} className="text-[#E06C75] mb-2" />
                        <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
                          {activeSlide.category}
                        </span>
                      </div>
                    )}
                  </Link>
                </div>

                {flashSlides.length > 1 && (
                  <div className="px-5 py-2.5 bg-[#FAF9F6]/80 dark:bg-[#141416]/80 border-t border-[#E5E2DC] dark:border-[#2A2A2A] flex items-center justify-center gap-2">
                    {flashSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Show headline ${idx + 1}`}
                        onClick={() => setCarouselIdx(idx)}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === carouselIdx ? "w-7 bg-[#7A1324]" : "w-2 bg-[#D5D1C8] dark:bg-[#3A3A3A] hover:bg-[#A52A36]"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 1. ASYMMETRIC 'FRONT PAGE' 12-COLUMN EDITORIAL GRID */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.35 }}
              aria-label="Front Page Lead Story, Campus Briefs, and Trending"
              className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[#E5E2DC] dark:divide-[#2A2A2A] border-y border-[#E5E2DC] dark:border-[#2A2A2A] py-6 sm:py-8 gap-8 lg:gap-0"
            >
              {/* LEFT COLUMN (3 COLS): CAMPUS BRIEFS CHRONOLOGICAL FEED */}
              <div className="lg:col-span-3 lg:pr-6 order-2 lg:order-1 space-y-4">
                <div className="flex items-center justify-between border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-2">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA]">
                    Campus Briefs
                  </h2>
                  <Link to="/news" className="font-mono text-[11px] uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4">
                    All &rarr;
                  </Link>
                </div>
                <div className="divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
                  {topStories.length === 0 ? (
                    <p className="text-xs font-serif italic text-[#76726B] dark:text-[#A3A3A3] py-4">More campus dispatches coming soon.</p>
                  ) : (
                    topStories.map((story) => (
                      <article key={story.id} className="py-3.5 first:pt-0 last:pb-0 group">
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                          <span>{story.category || "News"}</span>
                          <span className="text-[#76726B] dark:text-[#8E8E8E]">{formatDate(story.published_at || story.created_at, { short: true })}</span>
                        </div>
                        <Link to={articleLink(story)} className="block mt-1">
                          <h3 className="font-serif font-bold tracking-tight text-base text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] group-hover:underline decoration-1 underline-offset-4 leading-snug">
                            {cleanEditorialText(story.title)}
                          </h3>
                        </Link>
                        <p className="font-mono text-[10px] text-[#76726B] dark:text-[#8E8E8E] mt-1.5">
                          {story.author_name || "Staff"} &bull; {estimateReadingTime(story.content)}
                        </p>
                      </article>
                    ))
                  )}
                </div>
              </div>

              {/* CENTER COLUMN (6 COLS): LEAD FEATURED ARTICLE */}
              <div className="lg:col-span-6 lg:px-6 order-1 lg:order-2">
                {featuredStory ? (
                  <article className="group space-y-4">
                    {featuredStory.image_url && (
                      <Link to={articleLink(featuredStory)} className="block rounded-xl bg-[#F3F1EC] dark:bg-[#141416] aspect-[4/3] w-full overflow-hidden border border-[#E5E2DC] dark:border-[#2A2A2A] p-3 shadow-sm">
                        <SmartImage
                          src={featuredStory.image_url}
                          alt={cleanEditorialText(featuredStory.title)}
                          mode="hero"
                          fit="contain"
                          containerClassName="w-full h-full bg-[#F3F1EC] dark:bg-[#141416]"
                          className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      </Link>
                    )}

                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-wider">
                        <span className="bg-[#7A1424] text-white px-2.5 py-0.5 text-[10px] font-bold">
                          {featuredStory.category || "Lead Story"}
                        </span>
                        {featuredStory.is_special_coverage && (
                          <span className="border border-[#1A1A1A] dark:border-[#EAEAEA] text-[#1A1A1A] dark:text-[#EAEAEA] px-2 py-0.5 text-[10px] font-bold">
                            {featuredStory.special_coverage_label || "Special Coverage"}
                          </span>
                        )}
                        {featuredStory.fact_check_status === "verified" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5">
                            <ShieldCheck size={12} /> Fact-Checked
                          </span>
                        )}
                      </div>

                      <Link to={articleLink(featuredStory)} className="block">
                        <h1 className="font-serif font-black tracking-tight text-3xl sm:text-4xl lg:text-[42px] text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] transition-colors leading-[1.1]">
                          {cleanEditorialText(featuredStory.title)}
                        </h1>
                      </Link>

                      <p className="font-sans text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">
                        {cleanDeck(featuredStory)}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5E2DC] dark:border-[#2A2A2A] font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3]">
                        <span>
                          By <strong className="text-[#1A1A1A] dark:text-[#EAEAEA]">{featuredStory.author_name || "Editorial Staff"}</strong> &bull;{" "}
                          {formatDate(featuredStory.published_at || featuredStory.created_at)} &bull;{" "}
                          {estimateReadingTime(featuredStory.content)}
                        </span>
                        <Link
                          to={articleLink(featuredStory)}
                          className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4"
                        >
                          Read Report <ArrowRight size={13} />
                        </Link>
                      </div>
                    </div>
                  </article>
                ) : (
                  <div className="border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] p-12 text-center">
                    <Newspaper size={36} className="mx-auto text-[#76726B] mb-3" />
                    <p className="font-serif text-[#4A4742] dark:text-[#B5B5B5]">No published stories yet. Visit the Newsroom CMS to publish the lead story.</p>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN (3 COLS): TRENDING / MOST READ NUMBERED LIST */}
              <div className="lg:col-span-3 lg:pl-6 order-3 space-y-4">
                <div className="border-b border-[#7A1424] pb-2 flex items-center justify-between">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] flex items-center gap-1.5">
                    <TrendingUp size={14} /> Trending / Most Read
                  </h2>
                </div>
                <ol className="divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
                  {mostRead.map((item, idx) => (
                    <li key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3 group">
                      <span className="font-serif font-black text-2xl text-[#7A1424] dark:text-[#E06C75] leading-none w-5 shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <Link
                          to={articleLink(item)}
                          className="font-serif font-bold tracking-tight text-sm text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] group-hover:underline decoration-1 underline-offset-4 leading-snug line-clamp-2 block"
                        >
                          {cleanEditorialText(item.title)}
                        </Link>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#8E8E8E] mt-1">
                          {item.category} &bull; {Number(item.views || 0).toLocaleString()} reads
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </motion.section>

            {/* 2. CAMPUS NEWS & FEATURES / SPECIAL REPORTS */}
            {(campusNews.length > 0 || featuresAndSpecials.length > 0) && (
              <section className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[#E5E2DC] dark:divide-[#2A2A2A] gap-8 lg:gap-0">
                {campusNews.length > 0 && (
                  <div className={`${featuresAndSpecials.length > 0 ? "lg:col-span-7 lg:pr-8" : "lg:col-span-12"} space-y-5`}>
                    <div className="flex items-center justify-between border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-2">
                      <h2 className="font-serif font-black tracking-tight text-2xl text-[#1A1A1A] dark:text-[#EAEAEA]">Campus News</h2>
                      <Link to="/news?category=Campus+News" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4 flex items-center gap-1">
                        All Campus News <ChevronRight size={14} />
                      </Link>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {campusNews.map((item) => (
                        <article key={item.id} className="rounded-xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324]/50 hover:-translate-y-0.5 transition-all duration-300 flex flex-col overflow-hidden group shadow-sm">
                          {item.image_url && (
                            <Link to={articleLink(item)} className="bg-[#F3F1EC] dark:bg-[#141416] block aspect-[4/3] w-full overflow-hidden border-b border-[#E5E2DC] dark:border-[#2A2A2A] p-2">
                              <SmartImage
                                src={item.image_url}
                                alt={cleanEditorialText(item.title)}
                                mode="card"
                                fit="contain"
                                containerClassName="w-full h-full bg-[#F3F1EC] dark:bg-[#141416]"
                                className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-300"
                              />
                            </Link>
                          )}
                          <div className="p-4 flex-1 flex flex-col justify-between">
                            <div>
                              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                                {item.category}
                              </span>
                              <Link to={articleLink(item)}>
                                <h3 className="font-serif font-bold tracking-tight text-lg text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] leading-snug mt-1 mb-2">
                                  {cleanEditorialText(item.title)}
                                </h3>
                              </Link>
                              <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed line-clamp-2">{cleanDeck(item)}</p>
                            </div>
                            <p className="font-mono text-[11px] text-[#76726B] dark:text-[#8E8E8E] mt-3 pt-2 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
                              {formatDate(item.published_at || item.created_at)}
                            </p>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {featuresAndSpecials.length > 0 && (
                  <div className={`${campusNews.length > 0 ? "lg:col-span-5 lg:pl-8" : "lg:col-span-12"} space-y-5`}>
                    <div className="flex items-center justify-between border-b border-[#7A1424] pb-2">
                      <h2 className="font-serif font-black tracking-tight text-2xl text-[#1A1A1A] dark:text-[#EAEAEA]">Features &amp; Special Reports</h2>
                      <Link to="/news?category=Features" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4 flex items-center gap-1">
                        Explore <ChevronRight size={14} />
                      </Link>
                    </div>
                    <div className="rounded-xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A] overflow-hidden shadow-sm">
                      {featuresAndSpecials.map((item) => (
                        <article key={item.id} className="p-4 hover:bg-[#FAF9F6] dark:hover:bg-[#222226] transition-colors group">
                          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                            {item.category}
                          </span>
                          <Link to={articleLink(item)}>
                            <h3 className="font-serif font-bold tracking-tight text-base text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] leading-snug mt-0.5">
                              {cleanEditorialText(item.title)}
                            </h3>
                          </Link>
                          <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed line-clamp-2 mt-1">{cleanDeck(item)}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 3. EDITORIAL & OPINION (CIRCULAR AVATARS + PULL QUOTE) + SPORTS COVERAGE */}
            {(opinionAndEditorial.length > 0 || sportsStories.length > 0) && (
              <section className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[#E5E2DC] dark:divide-[#2A2A2A] border-t border-[#E5E2DC] dark:border-[#2A2A2A] pt-8 gap-8 lg:gap-0">
                {opinionAndEditorial.length > 0 && (
                  <div className={`${sportsStories.length > 0 ? "lg:col-span-6 lg:pr-8" : "lg:col-span-12"} space-y-4`}>
                    <div className="flex items-center justify-between border-b border-[#7A1424] pb-2">
                      <h2 className="font-serif font-black tracking-tight text-2xl text-[#1A1A1A] dark:text-[#EAEAEA] flex items-center gap-2">
                        <Quote size={18} className="text-[#7A1424] dark:text-[#E06C75]" /> Editorial &amp; Opinion
                      </h2>
                      <Link to="/news?category=Opinion" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4">
                        Columns
                      </Link>
                    </div>
                    <p className="text-xs font-serif italic text-[#76726B] dark:text-[#A3A3A3]">
                      Editorials reflect the official position of the Editorial Board; Opinion pieces represent the individual views of their writers.
                    </p>
                    <div className="divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
                      {opinionAndEditorial.map((item) => {
                        const authorName = item.author_name || "Editorial Board";
                        const matchedBoard = boardMembers.find(
                          (m) => m.full_name?.toLowerCase() === authorName.toLowerCase()
                        );
                        return (
                          <article key={item.id} className="py-4 first:pt-0 last:pb-0 flex items-start gap-4 group">
                            {matchedBoard?.photo_url ? (
                              <img
                                src={matchedBoard.photo_url}
                                alt={authorName}
                                className="w-11 h-11 rounded-full object-cover border border-[#E5E2DC] dark:border-[#2A2A2A] shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-full bg-[#7A1424] text-white font-serif font-black text-base flex items-center justify-center shrink-0">
                                {authorName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1 border-l-2 border-[#7A1424]/40 pl-3.5">
                              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                                {item.category}
                              </span>
                              <Link to={articleLink(item)}>
                                <h3 className="font-serif italic font-bold tracking-tight text-lg text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] leading-snug mt-0.5">
                                  &ldquo;{cleanEditorialText(item.title)}&rdquo;
                                </h3>
                              </Link>
                              <p className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3] mt-1">
                                By {authorName}
                              </p>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                )}

                {sportsStories.length > 0 && (
                  <div className={`${opinionAndEditorial.length > 0 ? "lg:col-span-6 lg:pl-8" : "lg:col-span-12"} space-y-4`}>
                    <div className="flex items-center justify-between border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-2">
                      <h2 className="font-serif font-black tracking-tight text-2xl text-[#1A1A1A] dark:text-[#EAEAEA] flex items-center gap-2">
                        <Trophy size={18} className="text-[#7A1424] dark:text-[#E06C75]" /> Sports Coverage
                      </h2>
                      <Link to="/news?category=Sports" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4">
                        All Sports
                      </Link>
                    </div>
                    <div className="divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
                      {sportsStories.map((item) => (
                        <article key={item.id} className="py-3.5 first:pt-0 last:pb-0 group">
                          <Link to={articleLink(item)}>
                            <h3 className="font-serif font-bold tracking-tight text-lg text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] leading-snug">
                              {cleanEditorialText(item.title)}
                            </h3>
                          </Link>
                          <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed line-clamp-2 mt-1">{cleanDeck(item)}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* LITERARY & CREATIVE WRITING */}
            {literaryWorks.length > 0 && (
              <section className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#7A1324] pb-3 mb-6">
                  <div>
                    <h2 className="font-serif font-bold tracking-tight text-2xl text-[#1A1A1A] dark:text-[#EAEAEA]">
                      Literary &amp; Creative Writing
                    </h2>
                    <p className="text-xs font-serif italic text-[#76726B] dark:text-[#A3A3A3] mt-0.5">
                      Campus poetry, prose, essays, and student creative expression
                    </p>
                  </div>
                  <Link
                    to="/news?category=Literary"
                    className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4 shrink-0"
                  >
                    All Literary &rarr;
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                  {literaryWorks.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl bg-[#FAF9F6] dark:bg-[#141416] border border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324]/50 hover:-translate-y-0.5 p-5 flex flex-col justify-between transition-all duration-300 group"
                    >
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                          {item.category || "Literary"}
                        </span>
                        <Link to={articleLink(item)}>
                          <h3 className="font-serif font-bold tracking-tight text-lg text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] leading-snug mt-1">
                            {cleanEditorialText(item.title)}
                          </h3>
                        </Link>
                        <p className="font-serif italic text-xs text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed mt-2 line-clamp-4 whitespace-pre-line">
                          {cleanDeck(item)}
                        </p>
                      </div>
                      <p className="font-mono text-[10px] text-[#76726B] dark:text-[#8E8E8E] mt-3 pt-2 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
                        By {item.author_name || "Campus Writer"} &bull;{" "}
                        {formatDate(item.published_at || item.created_at, { short: true })}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* 4. OFFICIAL ANNOUNCEMENTS & CAMPUS EVENTS */}
            <section className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[#E5E2DC] dark:divide-[#2A2A2A] gap-8 lg:gap-0">
              <div className="lg:col-span-6 lg:pr-8 space-y-4">
                <div className="flex items-center justify-between border-b border-[#7A1424] pb-2">
                  <h2 className="font-serif font-black tracking-tight text-xl text-[#1A1A1A] dark:text-[#EAEAEA] flex items-center gap-2">
                    <Bell size={18} className="text-[#7A1424] dark:text-[#E06C75]" /> Official Announcements
                  </h2>
                  <Link to="/announcements" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4">
                    View All
                  </Link>
                </div>
                <div className="rounded-xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A] overflow-hidden shadow-sm">
                  {announcements.map((ann) => (
                    <Link
                      key={ann.id}
                      to={`/announcements?id=${ann.id}`}
                      className="block p-4 hover:bg-[#FAF9F6] dark:hover:bg-[#222226] transition-colors group"
                    >
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                        Campus Advisory &bull; {formatDate(ann.created_at)}
                      </p>
                      <h3 className="font-serif font-bold tracking-tight text-base text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] mt-0.5">
                        {cleanEditorialText(ann.title)}
                      </h3>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 lg:pl-8 space-y-4">
                <div className="flex items-center justify-between border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-2">
                  <h2 className="font-serif font-black tracking-tight text-xl text-[#1A1A1A] dark:text-[#EAEAEA] flex items-center gap-2">
                    <Calendar size={18} className="text-[#7A1424] dark:text-[#E06C75]" /> Campus Events
                  </h2>
                  <Link to="/events" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4">
                    Full Calendar
                  </Link>
                </div>
                <div className="rounded-xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A] overflow-hidden shadow-sm">
                  {events.map((ev) => {
                    const parts = formatEventDateParts(ev.event_date);
                    return (
                      <Link
                        key={ev.id}
                        to={`/events?id=${ev.id}`}
                        className="flex items-center gap-4 p-4 hover:bg-[#FAF9F6] dark:hover:bg-[#222226] transition-colors group"
                      >
                        <div className="w-14 h-14 rounded-lg bg-[#7A1324] text-white flex flex-col items-center justify-center shrink-0">
                          <span className="font-mono text-[10px] font-bold uppercase">{parts.monthShort}</span>
                          <span className="text-xl font-serif font-black leading-none">{parts.day}</span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-serif font-bold tracking-tight text-base text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] truncate">
                            {ev.title}
                          </h3>
                          <p className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3] flex items-center gap-1 mt-0.5 truncate">
                            <MapPin size={12} /> {ev.location || "AMA Lipa Campus"}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 5. HIGH-CONTRAST DARK CONTAINER BAND: PHOTOJOURNALISM & PHOTO ESSAYS */}
            {galleryAlbums.length > 0 && (
              <section className="rounded-2xl bg-[#121212] text-[#EAEAEA] border border-[#2A2A2A] p-6 sm:p-8 space-y-6 shadow-xl">
                <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3.5">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#E06C75]">
                      Visual Journalism
                    </span>
                    <h2 className="font-serif font-bold tracking-tight text-2xl text-white flex items-center gap-2 mt-0.5">
                      <Camera size={20} className="text-[#E06C75]" /> Photojournalism &amp; Photo Essays
                    </h2>
                  </div>
                  <Link to="/gallery" className="font-mono text-xs font-bold uppercase tracking-wider text-[#E06C75] hover:underline underline-offset-4 flex items-center gap-1">
                    Open Gallery <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {galleryAlbums.map((album) => {
                    const cover = Array.isArray(album.images) && album.images[0];
                    return (
                      <Link
                        key={album.id}
                        to="/gallery"
                        className="rounded-xl bg-[#18181B] border border-[#27272A] hover:border-[#E06C75]/60 hover:-translate-y-0.5 overflow-hidden group transition-all duration-300"
                      >
                        {cover && (
                          <div className="aspect-[4/3] w-full overflow-hidden bg-[#141416] p-2 border-b border-[#27272A]">
                            <SmartImage
                              src={cover}
                              alt={album.title}
                              mode="card"
                              fit="contain"
                              containerClassName="w-full h-full bg-[#141416]"
                              className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          </div>
                        )}
                        <div className="p-3.5">
                          <h3 className="font-serif font-bold tracking-tight text-sm text-[#EAEAEA] group-hover:text-[#E06C75] truncate">
                            {album.title}
                          </h3>
                          <p className="font-mono text-[11px] text-[#A3A3A3] mt-1">
                            {Array.isArray(album.images) ? album.images.length : 0} photographs
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 6. PUBLICATION INFO, VERIFIED EDITORIAL BOARD & NEWSLETTER */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 rounded-2xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] p-6 sm:p-7 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#7A1424] pb-2 mb-4">
                  <h2 className="font-serif font-black tracking-tight text-xl text-[#1A1A1A] dark:text-[#EAEAEA] flex items-center gap-2">
                    <Users size={18} className="text-[#7A1424] dark:text-[#E06C75]" /> Editorial Board &amp; Masthead
                  </h2>
                  <Link to="/editorial-board" className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline underline-offset-4">
                    Full Board
                  </Link>
                </div>
                {boardMembers.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {boardMembers.map((m) => (
                      <div key={m.id} className="p-3 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6] dark:bg-[#181818]">
                        <p className="font-serif font-bold text-sm text-[#1A1A1A] dark:text-[#EAEAEA]">{m.full_name}</p>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">{m.position}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm font-serif text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">
                    {PUBLICATION.name} is managed by student journalists and advised by faculty at {PUBLICATION.institution}. Verified Editorial Board appointments are published on our{" "}
                    <Link to="/editorial-board" className="text-[#7A1424] dark:text-[#E06C75] font-bold underline">
                      Editorial Board
                    </Link>{" "}
                    directory.
                  </p>
                )}
              </div>

              <div className="lg:col-span-5 space-y-6">
                <PublicationEmblem3D compact />
                <div className="rounded-2xl bg-[#7A1324] text-white p-6 sm:p-7 border border-[#5B0E1A] flex flex-col justify-between shadow-lg">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/80 mb-1">
                    Campus Dispatch
                  </p>
                  <h2 className="font-serif font-black tracking-tight text-2xl mb-2">
                    Subscribe to The Binary Bulletin
                  </h2>
                  <p className="text-xs text-white/90 leading-relaxed mb-4">
                    Receive verified campus news, special reports, and official academic notices directly in your inbox.
                  </p>
                </div>
                {subscribed ? (
                  <div className="bg-[#121212] p-4 flex items-center gap-2 text-xs font-bold">
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                    Thank you for subscribing to The Binary Bulletin.
                  </div>
                ) : (
                  <form onSubmit={handleSubscribe} className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your email address"
                        className="flex-1 px-3 py-2.5 bg-white text-[#1A1A1A] text-sm outline-none"
                      />
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-[#121212] text-white font-mono text-xs font-bold uppercase tracking-wider hover:bg-black transition"
                      >
                        Subscribe
                      </button>
                    </div>
                    {subscribeError && <p className="text-xs text-amber-200">{subscribeError}</p>}
                  </form>
                )}
              </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
