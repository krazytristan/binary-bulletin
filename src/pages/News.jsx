import { useEffect, useState, useMemo } from "react";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import { Link, useSearchParams } from "react-router-dom";
import { Search, ChevronUp, Newspaper, Quote, BookOpen, Trophy, Camera } from "lucide-react";
import {
  PUBLICATION,
  formatDate,
  cleanEditorialText,
  isMetadataTagExcerpt,
  isPublishedPublicly,
  normalizeCategoryName,
  estimateReadingTime,
} from "../utils/editorial";
import { applyPageSeo } from "../utils/seo";

const FALLBACK_CATEGORIES = [
  "News",
  "Campus News",
  "Features",
  "Editorial",
  "Opinion",
  "Literary",
  "Sports",
  "The Binar",
  "Photojournalism",
  "Special Reports",
];

const PAGE_SIZE = 12;

export default function News() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [articles, setArticles] = useState([]);
  const [dbCategories, setDbCategories] = useState([]);
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "All");
  const [sortBy, setSortBy] = useState("newest");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const urlCat = searchParams.get("category");
    const urlQ = searchParams.get("q");
    if (urlCat) setCategory(urlCat);
    if (urlQ !== null) setSearch(urlQ);
    setVisibleCount(PAGE_SIZE);
  }, [searchParams]);

  useEffect(() => {
    applyPageSeo({
      title: category === "All" ? "News & Digital Archives" : `${category} Archive`,
      description: `Browse published ${category === "All" ? "campus news, features, literary works, editorials, and sports" : category} articles from ${PUBLICATION.name}.`,
    });
  }, [category]);

  useEffect(() => {
    fetchArticlesAndCategories();
    const handleScroll = () => setShowScrollTop(window.scrollY > 400);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const fetchArticlesAndCategories = async () => {
    setLoading(true);
    try {
      const [artRes, annRes, catRes] = await Promise.all([
        supabase.from("articles").select("*").order("created_at", { ascending: false }),
        supabase.from("announcements").select("*").order("created_at", { ascending: false }),
        supabase.from("categories").select("*").order("sort_order", { ascending: true }),
      ]);
      if (artRes.error) throw artRes.error;

      const activeCats = (catRes.data || []).filter((c) => c.is_active !== false);
      setDbCategories(activeCats);

      const now = new Date();
      const publicArticles = (artRes.data || []).filter((item) => isPublishedPublicly(item, now));

      const normalizedArticles = publicArticles.map((item) => ({
        ...item,
        sourceType: "article",
        category: normalizeCategoryName(item.category),
      }));

      const normalizedAnnouncements = (annRes.data || []).map((item) => ({
        ...item,
        sourceType: "announcement",
        category: "Official Notice",
        author_name: item.author_name || "Campus Administration",
      }));

      const allArticles = [...normalizedArticles, ...normalizedAnnouncements].sort(
        (a, b) => new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at)
      );

      setArticles(allArticles);
    } catch (err) {
      console.error("Error fetching articles:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const categoryTabs = useMemo(() => {
    const names = dbCategories.length > 0
      ? dbCategories.map((c) => c.name)
      : FALLBACK_CATEGORIES;
    const unique = Array.from(new Set(["All", ...names, "Official Notice"]));
    return unique;
  }, [dbCategories]);

  const activeCategoryMeta = useMemo(() => {
    return dbCategories.find((c) => c.name.toLowerCase() === category.toLowerCase()) || null;
  }, [dbCategories, category]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const catLower = category.toLowerCase();
    const list = articles.filter((a) => {
      const matchesSearch =
        !term ||
        a.title?.toLowerCase().includes(term) ||
        a.subheadline?.toLowerCase().includes(term) ||
        a.excerpt?.toLowerCase().includes(term) ||
        a.content?.toLowerCase().includes(term) ||
        a.author_name?.toLowerCase().includes(term) ||
        a.category?.toLowerCase().includes(term);
      const itemCat = (a.category || "").toLowerCase();
      const matchesCategory =
        category === "All" ||
        itemCat === catLower ||
        (catLower === "features" && itemCat === "feature") ||
        (catLower === "feature" && itemCat === "features");
      return matchesSearch && matchesCategory;
    });
    if (sortBy === "views") {
      return [...list].sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0));
    }
    return list;
  }, [articles, search, category, sortBy]);

  const paginated = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const hasMore = filtered.length > visibleCount;

  const latest = useMemo(() => {
    return (
      filtered.find((a) => a.sourceType === "article" && a.image_url) ||
      filtered[0]
    );
  }, [filtered]);

  const getSummary = (item) => {
    if (!item) return "";
    if (item.subheadline) return cleanEditorialText(item.subheadline);
    if (item.excerpt && !isMetadataTagExcerpt(item.excerpt)) {
      return cleanEditorialText(item.excerpt);
    }
    return cleanEditorialText(item.content || "");
  };

  const handleSelectCategory = (cat) => {
    setCategory(cat);
    setVisibleCount(PAGE_SIZE);
    if (cat === "All") {
      searchParams.delete("category");
    } else {
      searchParams.set("category", cat);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const catLower = category.toLowerCase();
  const isLiteraryMode = catLower === "literary";
  const isOpEdMode = catLower === "editorial" || catLower === "opinion";
  const isSportsMode = catLower === "sports";
  const isPhotoMode = catLower === "photojournalism";

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1424] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full">
        {/* --- HEADER --- */}
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 mb-8 md:mb-10 shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-[#7A1324]/[0.07] dark:bg-[#7A1324]/20 blur-3xl"
          />
          <p className="relative z-10 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-2">
            {category === "All"
              ? "Campus Reporting & Digital Archives"
              : activeCategoryMeta?.description || "Editorial Section Archive"}
          </p>
          <h1 className="relative z-10 font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] mb-5 text-[#1A1A1A] dark:text-[#EAEAEA]">
            {category === "All" ? "News & Archive" : category}
          </h1>

          {/* EDITORIAL SEARCH BAR & SORT */}
          <div className="relative z-10 mt-4 mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="relative flex-1 max-w-2xl group">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#76726B] dark:text-[#A3A3A3] group-focus-within:text-[#7A1324] transition-colors"
                size={16}
              />
              <input
                type="text"
                aria-label="Search news and archive"
                placeholder="Search stories, authors, or topics..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl bg-[#FAF9F6] dark:bg-[#121212] border border-[#E5E2DC] dark:border-[#2A2A2A] py-2.5 pl-10 pr-4 text-sm sm:text-base font-sans text-[#1A1A1A] dark:text-[#EAEAEA] placeholder:text-[#76726B]/70 outline-none focus:border-[#7A1324] transition-colors"
              />
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-xs text-[#76726B] dark:text-[#A3A3A3] tabular-nums">
                Showing {filtered.length} {filtered.length === 1 ? "result" : "results"}
                {search.trim() ? ` for "${search.trim()}"` : ""}
              </span>
              <div className="inline-flex rounded-lg overflow-hidden border border-[#E5E2DC] dark:border-[#2A2A2A] bg-[#FAF9F6] dark:bg-[#121212] p-0.5">
                <button
                  type="button"
                  onClick={() => setSortBy("newest")}
                  className={`px-3 py-1.5 rounded-md font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    sortBy === "newest"
                      ? "bg-[#7A1324] text-white font-bold"
                      : "text-[#76726B] dark:text-[#A3A3A3] hover:text-[#1A1A1A] dark:hover:text-white"
                  }`}
                >
                  Newest
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy("views")}
                  className={`px-3 py-1.5 rounded-md font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    sortBy === "views"
                      ? "bg-[#7A1324] text-white font-bold"
                      : "text-[#76726B] dark:text-[#A3A3A3] hover:text-[#1A1A1A] dark:hover:text-white"
                  }`}
                >
                  Most Read
                </button>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2 overflow-x-auto no-scrollbar pt-3 border-t border-[#E5E2DC] dark:border-[#2A2A2A] whitespace-nowrap">
            {categoryTabs.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-wider transition-colors shrink-0 ${
                  category.toLowerCase() === cat.toLowerCase()
                    ? "bg-[#7A1324] text-white font-bold"
                    : "bg-[#FAF9F6] dark:bg-[#121212] border border-[#E5E2DC] dark:border-[#2A2A2A] text-[#55524C] dark:text-[#A3A3A3] hover:border-[#7A1324]/50 hover:text-[#7A1324]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </header>

        {loading ? (
          <div className="animate-pulse space-y-8">
            <div className="h-[320px] bg-neutral-200 dark:bg-neutral-800" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-64 bg-neutral-200 dark:bg-neutral-800" />
              ))}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 px-6 border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] space-y-4">
            <BookOpen size={32} className="mx-auto text-[#7A1424]/70" />
            <h2 className="font-serif font-bold text-2xl text-[#1A1A1A] dark:text-[#EAEAEA]">
              No Published {category === "All" ? "Articles" : category} Matched
            </h2>
            <p className="text-sm font-serif text-[#4A4742] dark:text-[#B5B5B5] max-w-md mx-auto leading-relaxed">
              {search
                ? `No published articles matched "${search}". Try clearing your search or exploring one of the sections below.`
                : `Approved and published articles in the ${category} section will appear here automatically once cleared by the Editorial Board.`}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {["All", "News", "Features", "Opinion", "Sports"].map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    setSearch("");
                    handleSelectCategory(sug);
                  }}
                  className="px-3 py-1.5 border border-[#E5E2DC] dark:border-[#2A2A2A] font-mono text-xs uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1424] hover:text-[#7A1424] transition-colors"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        ) : search.trim() ? (
          /* --- SCANNABLE HORIZONTAL SEARCH RESULTS FEED --- */
          <div className="max-w-4xl divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A] border-y border-[#E5E2DC] dark:border-[#2A2A2A]">
            {paginated.map((a) => (
              <article key={a.id} className="py-6 flex flex-col sm:flex-row gap-5 items-start group">
                <Link
                  to={`/article/${a.slug || a.id}`}
                  className="w-full sm:w-56 aspect-[16/10] bg-[#1A1A1A] border border-[#E5E2DC] dark:border-[#2A2A2A] overflow-hidden shrink-0"
                >
                  {a.image_url ? (
                    <SmartImage
                      src={a.image_url}
                      mode="card"
                      fit="cover"
                      containerClassName="w-full h-full bg-[#1A1A1A]"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                      alt={a.title}
                      fallbackLabel={a.category}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#FAF9F6] dark:bg-[#1E1E1E] text-[#7A1424]/40">
                      <Newspaper size={26} />
                    </div>
                  )}
                </Link>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-wider">
                    <span className="text-[#7A1424] dark:text-[#E06C75] font-bold">{a.category}</span>
                    <span className="text-[#76726B] dark:text-[#A3A3A3]">{formatDate(a.published_at || a.created_at)}</span>
                  </div>
                  <Link to={`/article/${a.slug || a.id}`}>
                    <h2 className="font-serif font-bold tracking-tight text-xl sm:text-2xl text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1424] dark:group-hover:text-[#E06C75] leading-snug">
                      {cleanEditorialText(a.title)}
                    </h2>
                  </Link>
                  <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed line-clamp-2">
                    {getSummary(a)}
                  </p>
                  <p className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3]">
                    By {a.author_name || "Editorial Staff"} &bull; {estimateReadingTime(a.content)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        ) : isLiteraryMode ? (
          /* --- LITERARY MAGAZINE FOLIO LAYOUT --- */
          <div className="space-y-8">
            <div className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 text-center">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#7A1324] dark:text-[#E06C75]">
                The Binary Literary Folio
              </p>
              <p className="font-serif italic text-base sm:text-lg text-[#55524C] dark:text-[#A3A3A3] max-w-2xl mx-auto mt-2">
                Poetry, short fiction, creative nonfiction, and reflective essays written by AMA Computer College Lipa Campus students.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {paginated.map((a) => (
                <article
                  key={a.id}
                  className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 hover:border-[#7A1324]/50 hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-[#E06C75] mb-3">
                      <span>Literary Work</span>
                      <span>{formatDate(a.published_at || a.created_at)}</span>
                    </div>
                    <Link to={`/article/${a.slug || a.id}`}>
                      <h2 className="font-serif font-bold text-2xl sm:text-3xl text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1324] dark:hover:text-[#E06C75] transition mb-3">
                        {cleanEditorialText(a.title)}
                      </h2>
                    </Link>
                    <p className="font-serif italic text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed whitespace-pre-line line-clamp-5 bg-transparent p-4 border-l-4 border-[#7A1324]">
                      {cleanEditorialText(a.content || getSummary(a))}
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-[#E5E2DC] dark:border-[#2A2A2A] flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
                      By {a.author_name || "Campus Writer"}
                    </span>
                    <Link
                      to={`/article/${a.slug || a.id}`}
                      className="font-bold uppercase tracking-widest text-[#7A1424] hover:underline"
                    >
                      Read Full Piece &rarr;
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : isOpEdMode ? (
          /* --- EDITORIAL & OPINION COLUMN LAYOUT --- */
          <div className="space-y-6">
            <div className="glass-dark text-white p-5 rounded-xl flex items-center gap-3">
              <Quote size={20} className="text-[#A52A36] shrink-0" />
              <p className="text-xs sm:text-sm font-serif">
                {catLower === "editorial"
                  ? "Editorials represent the official institutional stance of The Binary Bulletin Editorial Board."
                  : "Opinion columns reflect the individual perspectives and analysis of their respective student writers."}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {paginated.map((a) => (
                <article
                  key={a.id}
                  className="glass-panel rounded-xl p-6 hover:border-[#7A1424] transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 bg-[#7A1424] text-white flex items-center justify-center font-serif font-black text-base shrink-0">
                        {(a.author_name || "E").charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#20232A]">{a.author_name || "Editorial Board"}</p>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                          {a.category} &bull; {formatDate(a.published_at || a.created_at)}
                        </p>
                      </div>
                    </div>
                    <Link to={`/article/${a.slug || a.id}`}>
                      <h2 className="font-serif font-black text-2xl text-[#20232A] hover:text-[#7A1424] leading-snug mb-2">
                        {cleanEditorialText(a.title)}
                      </h2>
                    </Link>
                    <p className="font-serif text-sm text-gray-600 leading-relaxed line-clamp-3">
                      {getSummary(a)}
                    </p>
                  </div>
                  <Link
                    to={`/article/${a.slug || a.id}`}
                    className="mt-4 pt-3 border-t border-gray-100 text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:underline"
                  >
                    Read Column &rarr;
                  </Link>
                </article>
              ))}
            </div>
          </div>
        ) : (
          /* --- STANDARD NEWSPAPER / SPORTS / PHOTOJOURNALISM GRID --- */
          <div className="space-y-12">
            {/* LEAD STORY SPOTLIGHT (ALL OR NEWS) */}
            {latest && !search && category === "All" && (
              <article className="hidden lg:grid grid-cols-2 gap-8 border-b-2 border-[#20232A] pb-12 group">
                <Link
                  to={`/article/${latest.slug || latest.id}`}
                  className="aspect-[16/10] overflow-hidden bg-gray-100 border-2 border-[#20232A] relative"
                >
                  {latest.image_url ? (
                    <SmartImage
                      src={latest.image_url}
                      mode="card"
                      fit="cover"
                      containerClassName="w-full h-full bg-[#20232A]"
                      className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
                      alt={latest.title}
                      fallbackLabel={latest.category}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-white">
                      <Newspaper size={36} className="text-[#7A1424]/40 mb-2" />
                      <span className="text-xs font-bold uppercase tracking-widest text-[#7A1424]/60">
                        {latest.category}
                      </span>
                    </div>
                  )}
                  <div className="absolute top-0 left-0 bg-[#7A1424] px-3 py-1 text-[10px] font-sans font-bold uppercase tracking-widest text-white">
                    Lead Story
                  </div>
                </Link>
                <div className="flex flex-col justify-center">
                  <div className="flex items-center gap-3 mb-4 text-xs font-bold uppercase tracking-widest text-gray-500">
                    <span className="text-white bg-[#A52A36] px-2.5 py-0.5">
                      {latest.category}
                    </span>
                    <span>{formatDate(latest.published_at || latest.created_at)}</span>
                  </div>
                  <Link to={`/article/${latest.slug || latest.id}`}>
                    <h2 className="text-3xl md:text-4xl font-serif font-black leading-tight mb-4 group-hover:text-[#7A1424] transition-colors text-[#20232A]">
                      {cleanEditorialText(latest.title)}
                    </h2>
                  </Link>
                  <p className="text-base text-gray-700 font-serif leading-relaxed mb-6 line-clamp-4">
                    {getSummary(latest)}
                  </p>
                  <div className="text-xs font-bold uppercase tracking-widest text-gray-500">
                    By <span className="text-[#7A1424]">{latest.author_name || "Editorial Staff"}</span> &bull;{" "}
                    {estimateReadingTime(latest.content)}
                  </div>
                </div>
              </article>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8 md:gap-y-12">
              {paginated.map((a) => {
                const isLeadDesktop =
                  latest && a.id === latest.id && !search && category === "All";
                return (
                  <article
                    key={a.id}
                    className={`group flex flex-col bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-4 hover:border-[#7A1424] dark:hover:border-[#E06C75] transition-colors ${
                      isLeadDesktop ? "lg:hidden" : ""
                    }`}
                  >
                    <Link
                      to={`/article/${a.slug || a.id}`}
                      className="block aspect-[4/3] overflow-hidden bg-[#1A1A1A] border border-[#E5E2DC] dark:border-[#2A2A2A] mb-4"
                    >
                      {a.image_url ? (
                        <SmartImage
                          src={a.image_url}
                          mode="card"
                          fit="cover"
                          containerClassName="w-full h-full bg-[#1A1A1A]"
                          className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                          alt={a.title}
                          fallbackLabel={a.category}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-transparent p-6 text-center">
                          {isSportsMode ? (
                            <Trophy size={28} className="text-[#7A1424]/50 mb-2" />
                          ) : isPhotoMode ? (
                            <Camera size={28} className="text-[#7A1424]/50 mb-2" />
                          ) : (
                            <Newspaper size={28} className="text-[#7A1424]/50 mb-2" />
                          )}
                          <span className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424]/70">
                            {a.category}
                          </span>
                        </div>
                      )}
                    </Link>
                    <div className="flex items-center justify-between mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      <span className="text-[#7A1424]">{a.category}</span>
                      <span>{formatDate(a.published_at || a.created_at)}</span>
                    </div>
                    <Link to={`/article/${a.slug || a.id}`}>
                      <h3 className="text-xl font-serif font-black leading-snug mb-2 group-hover:text-[#7A1424] transition-colors text-[#20232A]">
                        {cleanEditorialText(a.title)}
                      </h3>
                    </Link>
                    <p className="text-sm text-gray-600 font-serif line-clamp-3 mb-3 leading-relaxed flex-1">
                      {getSummary(a)}
                    </p>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 pt-2 border-t border-gray-100">
                      By <span className="text-[#7A1424]">{a.author_name || "Editorial Staff"}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* INCREMENTAL PAGINATION */}
        {hasMore && (
          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="px-6 py-3 bg-[#7A1424] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] transition"
            >
              Load More Articles ({filtered.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </main>

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
          className="fixed bottom-6 right-6 p-3 bg-[#7A1424] text-white shadow-lg hover:bg-[#A52A36] transition z-40"
        >
          <ChevronUp size={20} />
        </button>
      )}

      <Footer />
    </div>
  );
}
