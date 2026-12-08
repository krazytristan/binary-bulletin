import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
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
    <div className="min-h-screen bg-transparent text-[#20232A] font-sans antialiased selection:bg-[#7A1424] selection:text-white flex flex-col">
      <Navbar />

      {/* MAINTENANCE BANNER IF ENABLED */}
      {siteSettings?.maintenance_mode && (
        <div className="bg-[#20232A] text-white text-center py-2.5 px-4 text-xs font-semibold">
          {siteSettings.maintenance_message}
        </div>
      )}

      {/* BREAKING NEWS TICKER */}
      {breakingItems.length > 0 && (
        <div className="bg-[#20232A] text-white border-b border-white/10 overflow-hidden">
          <div className="max-w-7xl mx-auto flex items-center">
            <div className="bg-[#A52A36] px-3 sm:px-4 py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest flex items-center gap-1.5 shrink-0 z-10">
              <Zap size={13} /> Breaking
            </div>
            <div className="overflow-hidden flex-1 py-2">
              <div className="animate-bb-ticker">
                {[...breakingItems, ...breakingItems].map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    to={item.link}
                    className="inline-flex items-center gap-3 px-6 text-xs font-medium text-white/90 hover:text-white whitespace-nowrap"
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

      {/* NEWSPAPER MASTHEAD */}
      <header className="bg-white border-b-4 border-[#20232A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-4 mb-5 border-b border-gray-200 text-[11px] font-bold uppercase tracking-widest text-gray-500">
            <span>{todayFormatted}</span>
            <span className="text-[#7A1424]">{PUBLICATION.institution}</span>
            <span>Digital Campus Edition &bull; {PUBLICATION.location}</span>
          </div>

          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <img
                src="/binary-logo.png"
                alt="The Binary Bulletin"
                className="h-14 w-14 sm:h-16 sm:w-16 object-contain"
              />
              <div>
                <h1 className="font-serif font-black text-3xl sm:text-5xl lg:text-6xl uppercase tracking-tight text-[#20232A] leading-none">
                  {PUBLICATION.name}
                </h1>
                <p className="text-xs sm:text-sm font-serif italic text-[#7A1424] mt-1.5">
                  {PUBLICATION.tagline} &mdash; &ldquo;{PUBLICATION.motto}&rdquo;
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to="/news"
                className="px-4 py-2 border-2 border-[#20232A] text-[11px] font-bold uppercase tracking-widest hover:bg-[#20232A] hover:text-white transition"
              >
                Digital Archives
              </Link>
              <Link
                to="/editorial-board"
                className="px-4 py-2 bg-[#7A1424] text-white text-[11px] font-bold uppercase tracking-widest hover:bg-[#A52A36] transition"
              >
                Editorial Board
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12 flex-1 w-full">
        {loading ? (
          <div className="glass-panel rounded-xl p-16 text-center font-serif italic text-gray-500">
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
                className="glass-panel rounded-xl overflow-hidden"
              >
                <div className="bg-[#7A1424] text-white px-4 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest">
                    <Zap size={13} className="shrink-0" />
                    <span>Flash Headlines</span>
                    <span className="text-white/70 font-normal hidden sm:inline">
                      &bull; {carouselIdx + 1} of {flashSlides.length}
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
                        className="p-1 bg-[#5B0E1A] hover:bg-[#20232A] text-white transition"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Next headline"
                        onClick={() => setCarouselIdx((prev) => (prev + 1) % flashSlides.length)}
                        className="p-1 bg-[#5B0E1A] hover:bg-[#20232A] text-white transition"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
                  <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between space-y-3 min-h-[210px] md:min-h-[256px]">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
                        <span className="bg-[#A52A36] text-white px-2.5 py-0.5">{activeSlide.category}</span>
                        <span className="text-gray-500">{activeSlide.date}</span>
                      </div>
                      <Link to={activeSlide.link} className="block group">
                        <h2 className="font-serif font-black text-xl sm:text-3xl text-[#20232A] group-hover:text-[#7A1424] leading-tight transition line-clamp-2">
                          {activeSlide.title}
                        </h2>
                      </Link>
                      <p className="text-xs sm:text-sm text-gray-600 line-clamp-2 leading-relaxed">
                        {activeSlide.deck}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
                      <span className="text-[11px] font-semibold text-gray-500">
                        By <strong className="text-[#20232A]">{activeSlide.author}</strong>
                      </span>
                      <Link
                        to={activeSlide.link}
                        className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:text-[#A52A36]"
                      >
                        Read Dispatch <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>

                  <Link
                    to={activeSlide.link}
                    className="md:col-span-5 bg-[#20232A] h-52 sm:h-60 md:h-64 w-full block overflow-hidden border-t md:border-t-0 md:border-l border-gray-200 relative shrink-0"
                  >
                    {activeSlide.image ? (
                      <SmartImage
                        src={activeSlide.image}
                        alt={activeSlide.title}
                        mode="card"
                        fit="cover"
                        containerClassName="w-full h-full bg-[#20232A]"
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#20232A] text-white/80 p-6 text-center">
                        <Newspaper size={34} className="text-[#A52A36] mb-2" />
                        <span className="text-[11px] font-bold uppercase tracking-widest">
                          {activeSlide.category}
                        </span>
                      </div>
                    )}
                  </Link>
                </div>

                {flashSlides.length > 1 && (
                  <div className="px-5 py-2.5 bg-transparent border-t border-gray-200 flex items-center justify-center gap-2">
                    {flashSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Show headline ${idx + 1}`}
                        onClick={() => setCarouselIdx(idx)}
                        className={`h-2 transition-all ${
                          idx === carouselIdx ? "w-6 bg-[#7A1424]" : "w-2 bg-gray-400 hover:bg-[#A52A36]"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 1. HERO FEATURED STORY + TOP STORIES SIDEBAR */}
            <section aria-label="Lead Story and Top Stories" className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-8">
                {featuredStory ? (
                  <article className="glass-panel rounded-xl overflow-hidden group">
                    {featuredStory.image_url && (
                      <Link to={articleLink(featuredStory)} className="block bg-[#20232A] aspect-[16/9] max-h-[460px] w-full overflow-hidden">
                        <SmartImage
                          src={featuredStory.image_url}
                          alt={cleanEditorialText(featuredStory.title)}
                          mode="hero"
                          fit="cover"
                          containerClassName="w-full h-full bg-[#20232A]"
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                        />
                      </Link>
                    )}
                    <div className="p-6 sm:p-8">
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <span className="bg-[#7A1424] text-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest">
                          {featuredStory.category || "Lead Story"}
                        </span>
                        {featuredStory.is_special_coverage && (
                          <span className="bg-[#20232A] text-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest">
                            {featuredStory.special_coverage_label || "Special Coverage"}
                          </span>
                        )}
                        {featuredStory.fact_check_status === "verified" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5">
                            <ShieldCheck size={12} /> Fact-Checked
                          </span>
                        )}
                      </div>

                      <Link to={articleLink(featuredStory)}>
                        <h2 className="font-serif font-black text-2xl sm:text-4xl text-[#20232A] group-hover:text-[#7A1424] transition leading-tight mb-3">
                          {cleanEditorialText(featuredStory.title)}
                        </h2>
                      </Link>

                      <p className="font-serif text-base text-gray-600 leading-relaxed mb-5">
                        {cleanDeck(featuredStory)}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-200 text-xs text-gray-500">
                        <span>
                          By <strong className="text-[#20232A]">{featuredStory.author_name || "Editorial Staff"}</strong> &bull;{" "}
                          {formatDate(featuredStory.published_at || featuredStory.created_at)} &bull;{" "}
                          {estimateReadingTime(featuredStory.content)}
                        </span>
                        <Link
                          to={articleLink(featuredStory)}
                          className="inline-flex items-center gap-1 font-bold uppercase tracking-widest text-[#7A1424] hover:text-[#A52A36]"
                        >
                          Read Full Report <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  </article>
                ) : (
                  <div className="glass-panel rounded-xl p-12 text-center">
                    <Newspaper size={36} className="mx-auto text-gray-300 mb-3" />
                    <p className="font-serif text-gray-600">No published stories yet. Visit the Newsroom CMS to publish the lead story.</p>
                  </div>
                )}
              </div>

              {/* TOP STORIES & LATEST NEWS */}
              <div className="lg:col-span-4 space-y-4">
                <div className="glass-panel rounded-xl p-5">
                  <h2 className="font-serif font-black text-lg uppercase tracking-tight text-[#20232A] border-b-2 border-[#7A1424] pb-2 mb-4 flex items-center justify-between">
                    <span>Top &amp; Latest Stories</span>
                    <Link to="/news" className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#7A1424] hover:underline">
                      View All
                    </Link>
                  </h2>
                  <div className="divide-y divide-gray-200">
                    {topStories.length === 0 ? (
                      <p className="text-xs font-serif italic text-gray-500 py-4">More campus dispatches coming soon.</p>
                    ) : (
                      topStories.map((story) => (
                        <article key={story.id} className="py-3.5 first:pt-0 last:pb-0 group">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                            {story.category || "News"}
                          </span>
                          <Link to={articleLink(story)}>
                            <h3 className="font-serif font-bold text-base text-[#20232A] group-hover:text-[#7A1424] leading-snug mt-0.5">
                              {cleanEditorialText(story.title)}
                            </h3>
                          </Link>
                          <p className="text-[11px] text-gray-500 mt-1">
                            {story.author_name || "Staff"} &bull; {formatDate(story.published_at || story.created_at)}
                          </p>
                        </article>
                      ))
                    )}
                  </div>
                </div>

                {/* MOST READ */}
                <div className="glass-dark text-white p-5 rounded-xl">
                  <h2 className="font-serif font-black text-base uppercase tracking-wider border-b border-white/15 pb-2 mb-4 flex items-center gap-2">
                    <TrendingUp size={16} className="text-[#A52A36]" /> Most-Read Articles
                  </h2>
                  <ol className="space-y-3">
                    {mostRead.map((item, idx) => (
                      <li key={item.id} className="flex items-start gap-3">
                        <span className="font-serif font-black text-xl text-[#A52A36] leading-none">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={articleLink(item)}
                            className="font-serif font-bold text-sm text-white hover:text-gray-300 leading-snug line-clamp-2"
                          >
                            {cleanEditorialText(item.title)}
                          </Link>
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            {item.category} &bull; {Number(item.views || 0).toLocaleString()} reads
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>

            {/* 2. CAMPUS NEWS & FEATURES / SPECIAL REPORTS (SHOWN ONLY WHEN PUBLISHED CONTENT EXISTS) */}
            {(campusNews.length > 0 || featuresAndSpecials.length > 0) && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {campusNews.length > 0 && (
                  <div className={`${featuresAndSpecials.length > 0 ? "lg:col-span-7" : "lg:col-span-12"} space-y-4`}>
                    <div className="flex items-center justify-between border-b-2 border-[#20232A] pb-2">
                      <h2 className="font-serif font-black text-2xl uppercase text-[#20232A]">Campus News</h2>
                      <Link to="/news?category=Campus+News" className="text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:underline flex items-center gap-1">
                        All Campus News <ChevronRight size={14} />
                      </Link>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      {campusNews.map((item) => (
                        <article key={item.id} className="glass-card rounded-xl hover:border-[#7A1424] transition flex flex-col">
                          {item.image_url && (
                            <Link to={articleLink(item)} className="bg-slate-100 block aspect-[16/10] w-full overflow-hidden">
                              <SmartImage
                                src={item.image_url}
                                alt={cleanEditorialText(item.title)}
                                mode="card"
                                fit="cover"
                                containerClassName="w-full h-full bg-slate-100"
                                className="w-full h-full object-cover object-center"
                              />
                            </Link>
                          )}
                          <div className="p-4 flex-1 flex flex-col justify-between">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                                {item.category}
                              </span>
                              <Link to={articleLink(item)}>
                                <h3 className="font-serif font-bold text-lg text-[#20232A] hover:text-[#7A1424] leading-snug mt-1 mb-2">
                                  {cleanEditorialText(item.title)}
                                </h3>
                              </Link>
                              <p className="text-xs text-gray-600 line-clamp-2">{cleanDeck(item)}</p>
                            </div>
                            <p className="text-[11px] text-gray-400 mt-3 pt-2 border-t border-gray-100">
                              {formatDate(item.published_at || item.created_at)}
                            </p>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {featuresAndSpecials.length > 0 && (
                  <div className={`${campusNews.length > 0 ? "lg:col-span-5" : "lg:col-span-12"} space-y-4`}>
                    <div className="flex items-center justify-between border-b-2 border-[#7A1424] pb-2">
                      <h2 className="font-serif font-black text-2xl uppercase text-[#20232A]">Features &amp; Special Reports</h2>
                      <Link to="/news?category=Features" className="text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:underline flex items-center gap-1">
                        Explore <ChevronRight size={14} />
                      </Link>
                    </div>
                    <div className="glass-panel rounded-xl divide-y divide-gray-200">
                      {featuresAndSpecials.map((item) => (
                        <article key={item.id} className="p-4 hover:bg-transparent transition">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#A52A36]">
                            {item.category}
                          </span>
                          <Link to={articleLink(item)}>
                            <h3 className="font-serif font-bold text-base text-[#20232A] hover:text-[#7A1424] leading-snug mt-0.5">
                              {cleanEditorialText(item.title)}
                            </h3>
                          </Link>
                          <p className="text-xs text-gray-600 line-clamp-2 mt-1">{cleanDeck(item)}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 3. EDITORIAL & OPINION + SPORTS COVERAGE */}
            {(opinionAndEditorial.length > 0 || sportsStories.length > 0) && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {opinionAndEditorial.length > 0 && (
                  <div className={`${sportsStories.length > 0 ? "lg:col-span-6" : "lg:col-span-12"} glass-panel rounded-xl p-6`}>
                    <div className="flex items-center justify-between border-b-2 border-[#7A1424] pb-2 mb-4">
                      <h2 className="font-serif font-black text-xl uppercase text-[#20232A] flex items-center gap-2">
                        <Quote size={18} className="text-[#7A1424]" /> Editorial &amp; Opinion
                      </h2>
                      <Link to="/news?category=Opinion" className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline">
                        Columns
                      </Link>
                    </div>
                    <p className="text-[11px] text-gray-500 italic mb-4">
                      Editorials reflect the official position of the Editorial Board; Opinion pieces represent the individual views of their writers.
                    </p>
                    <div className="divide-y divide-gray-200">
                      {opinionAndEditorial.map((item) => (
                        <article key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                            {item.category}
                          </span>
                          <Link to={articleLink(item)}>
                            <h3 className="font-serif font-bold text-lg text-[#20232A] hover:text-[#7A1424] leading-snug">
                              {cleanEditorialText(item.title)}
                            </h3>
                          </Link>
                          <p className="text-xs text-gray-500 mt-1">By {item.author_name || "Editorial Board"}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {sportsStories.length > 0 && (
                  <div className={`${opinionAndEditorial.length > 0 ? "lg:col-span-6" : "lg:col-span-12"} glass-panel rounded-xl p-6`}>
                    <div className="flex items-center justify-between border-b-2 border-[#20232A] pb-2 mb-4">
                      <h2 className="font-serif font-black text-xl uppercase text-[#20232A] flex items-center gap-2">
                        <Trophy size={18} className="text-[#7A1424]" /> Sports Coverage
                      </h2>
                      <Link to="/news?category=Sports" className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline">
                        All Sports
                      </Link>
                    </div>
                    <div className="divide-y divide-gray-200">
                      {sportsStories.map((item) => (
                        <article key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                          <Link to={articleLink(item)}>
                            <h3 className="font-serif font-bold text-lg text-[#20232A] hover:text-[#7A1424] leading-snug">
                              {cleanEditorialText(item.title)}
                            </h3>
                          </Link>
                          <p className="text-xs text-gray-600 line-clamp-2 mt-1">{cleanDeck(item)}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* LITERARY & CREATIVE WRITING */}
            {literaryWorks.length > 0 && (
              <section className="glass-panel rounded-xl p-6 sm:p-8">
                <div className="flex items-center justify-between border-b-2 border-[#7A1424] pb-2 mb-5">
                  <div>
                    <h2 className="font-serif font-black text-2xl uppercase text-[#20232A]">
                      Literary &amp; Creative Writing
                    </h2>
                    <p className="text-xs font-serif italic text-gray-500 mt-0.5">
                      Campus poetry, prose, essays, and student creative expression
                    </p>
                  </div>
                  <Link
                    to="/news?category=Literary"
                    className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline shrink-0"
                  >
                    All Literary &rarr;
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                  {literaryWorks.map((item) => (
                    <article
                      key={item.id}
                      className="bg-transparent border border-gray-200 hover:border-[#7A1424] p-4 flex flex-col justify-between transition"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                          {item.category || "Literary"}
                        </span>
                        <Link to={articleLink(item)}>
                          <h3 className="font-serif font-bold text-lg text-[#20232A] hover:text-[#7A1424] leading-snug mt-1">
                            {cleanEditorialText(item.title)}
                          </h3>
                        </Link>
                        <p className="font-serif italic text-xs text-gray-700 leading-relaxed mt-2 line-clamp-4 whitespace-pre-line">
                          {cleanDeck(item)}
                        </p>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-3 pt-2 border-t border-gray-200">
                        By {item.author_name || "Campus Writer"} &bull;{" "}
                        {formatDate(item.published_at || item.created_at)}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* 4. OFFICIAL ANNOUNCEMENTS & CAMPUS EVENTS */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between border-b-2 border-[#7A1424] pb-2">
                  <h2 className="font-serif font-black text-xl uppercase text-[#20232A] flex items-center gap-2">
                    <Bell size={18} className="text-[#7A1424]" /> Official Announcements
                  </h2>
                  <Link to="/announcements" className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline">
                    View All
                  </Link>
                </div>
                <div className="glass-panel rounded-xl divide-y divide-gray-200">
                  {announcements.map((ann) => (
                    <Link
                      key={ann.id}
                      to={`/announcements?id=${ann.id}`}
                      className="block p-4 hover:bg-transparent transition"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                        Campus Advisory &bull; {formatDate(ann.created_at)}
                      </p>
                      <h3 className="font-serif font-bold text-base text-[#20232A] mt-0.5">
                        {cleanEditorialText(ann.title)}
                      </h3>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between border-b-2 border-[#20232A] pb-2">
                  <h2 className="font-serif font-black text-xl uppercase text-[#20232A] flex items-center gap-2">
                    <Calendar size={18} className="text-[#7A1424]" /> Campus Events
                  </h2>
                  <Link to="/events" className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline">
                    Full Calendar
                  </Link>
                </div>
                <div className="glass-panel rounded-xl divide-y divide-gray-200">
                  {events.map((ev) => {
                    const parts = formatEventDateParts(ev.event_date);
                    return (
                      <Link
                        key={ev.id}
                        to={`/events?id=${ev.id}`}
                        className="flex items-center gap-4 p-4 hover:bg-transparent transition"
                      >
                        <div className="w-14 h-14 bg-[#7A1424] text-white flex flex-col items-center justify-center shrink-0">
                          <span className="text-[10px] font-bold uppercase">{parts.monthShort}</span>
                          <span className="text-xl font-serif font-black leading-none">{parts.day}</span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-serif font-bold text-base text-[#20232A] truncate">
                            {ev.title}
                          </h3>
                          <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                            <MapPin size={12} /> {ev.location || "AMA Lipa Campus"}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 5. PHOTOJOURNALISM & CAMPUS GALLERY */}
            {galleryAlbums.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b-2 border-[#20232A] pb-2">
                  <h2 className="font-serif font-black text-2xl uppercase text-[#20232A] flex items-center gap-2">
                    <Camera size={20} className="text-[#7A1424]" /> Photojournalism &amp; Campus Gallery
                  </h2>
                  <Link to="/gallery" className="text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:underline flex items-center gap-1">
                    Open Gallery <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {galleryAlbums.map((album) => {
                    const cover = Array.isArray(album.images) && album.images[0];
                    return (
                      <Link
                        key={album.id}
                        to="/gallery"
                        className="glass-panel rounded-xl overflow-hidden group"
                      >
                        {cover && (
                          <div className="aspect-[4/3] w-full overflow-hidden bg-[#20232A]">
                            <SmartImage
                              src={cover}
                              alt={album.title}
                              mode="card"
                              fit="cover"
                              containerClassName="w-full h-full bg-[#20232A]"
                              className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                            />
                          </div>
                        )}
                        <div className="p-3.5">
                          <h3 className="font-serif font-bold text-sm text-[#20232A] group-hover:text-[#7A1424] truncate">
                            {album.title}
                          </h3>
                          <p className="text-[11px] text-gray-500 mt-0.5">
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
              <div className="lg:col-span-7 glass-panel rounded-xl p-6">
                <div className="flex items-center justify-between border-b-2 border-[#7A1424] pb-2 mb-4">
                  <h2 className="font-serif font-black text-xl uppercase text-[#20232A] flex items-center gap-2">
                    <Users size={18} className="text-[#7A1424]" /> Editorial Board &amp; Masthead
                  </h2>
                  <Link to="/editorial-board" className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline">
                    Full Board
                  </Link>
                </div>
                {boardMembers.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {boardMembers.map((m) => (
                      <div key={m.id} className="p-3 border border-gray-200 bg-transparent">
                        <p className="font-serif font-bold text-sm text-[#20232A]">{m.full_name}</p>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A1424]">{m.position}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm font-serif text-gray-600 leading-relaxed">
                    {PUBLICATION.name} is managed by student journalists and advised by faculty at {PUBLICATION.institution}. Verified Editorial Board appointments are published on our{" "}
                    <Link to="/editorial-board" className="text-[#7A1424] font-bold underline">
                      Editorial Board
                    </Link>{" "}
                    directory.
                  </p>
                )}
              </div>

              <div className="lg:col-span-5 glass-maroon text-white p-6 rounded-xl flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/80 mb-1">
                    Campus Dispatch
                  </p>
                  <h2 className="font-serif font-black text-2xl uppercase mb-2">
                    Subscribe to The Binary Bulletin
                  </h2>
                  <p className="text-xs text-white/85 leading-relaxed mb-4">
                    Receive verified campus news, special reports, and official academic notices directly in your inbox.
                  </p>
                </div>
                {subscribed ? (
                  <div className="bg-[#20232A] p-4 flex items-center gap-2 text-xs font-bold">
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
                        className="flex-1 px-3 py-2.5 bg-white text-[#20232A] text-sm outline-none"
                      />
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-[#20232A] text-white text-xs font-bold uppercase tracking-widest hover:bg-black transition"
                      >
                        Subscribe
                      </button>
                    </div>
                    {subscribeError && <p className="text-xs text-amber-200">{subscribeError}</p>}
                  </form>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
