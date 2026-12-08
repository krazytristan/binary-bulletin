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
    return articles.filter((a) => {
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
  }, [articles, search, category]);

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

      <main className="max-w-7xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10 md:py-12 flex-1 w-full">
        {/* --- HEADER --- */}
        <header className="mb-8 md:mb-10 border-b border-[#1A1A1A] dark:border-[#EAEAEA] pb-5 md:pb-8">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-2 sm:mb-3">
            {category === "All"
              ? "Campus Reporting & Digital Archives"
              : activeCategoryMeta?.description || "Editorial Section Archive"}
          </p>
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-serif font-black tracking-tight mb-4 sm:mb-6 text-[#1A1A1A] dark:text-[#EAEAEA]">
            {category === "All" ? "News & Archive" : category}
          </h1>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
            <div className="flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-1 whitespace-nowrap -mx-3.5 px-3.5 md:mx-0 md:px-0">
              {categoryTabs.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`min-h-[40px] flex items-center text-xs font-bold uppercase tracking-widest transition-colors shrink-0 pb-1 ${
                    category.toLowerCase() === cat.toLowerCase()
                      ? "text-[#7A1424] border-b-2 border-[#7A1424]"
                      : "text-gray-500 hover:text-[#7A1424]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64 group">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7A1424] transition-colors"
                size={15}
              />
              <input
                type="text"
                aria-label="Search news and archive"
                placeholder="Search title, author, topic..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-h-[42px] bg-white border border-gray-300 rounded-none py-2 pl-9 pr-4 text-sm sm:text-xs font-medium outline-none focus:border-[#7A1424] transition-colors"
              />
            </div>
          </div>
        </header>

        {loading ? (
          <div className="animate-pulse space-y-8">
            <div className="h-[320px] bg-gray-200" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-64 bg-gray-200" />
              ))}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 px-6 border-2 border-[#20232A] bg-white space-y-3">
            <BookOpen size={32} className="mx-auto text-[#7A1424]/60" />
            <h2 className="font-serif font-bold text-xl text-[#20232A]">
              No Published {category === "All" ? "Articles" : category} Yet
            </h2>
            <p className="text-sm font-serif text-gray-600 max-w-md mx-auto">
              {search
                ? `No published articles matched "${search}".`
                : `Approved and published articles in the ${category} section will appear here automatically once cleared by the Editorial Board.`}
            </p>
          </div>
        ) : isLiteraryMode ? (
          /* --- LITERARY MAGAZINE FOLIO LAYOUT --- */
          <div className="space-y-8">
            <div className="glass-panel rounded-xl p-6 sm:p-8 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#7A1424]">
                The Binary Literary Folio
              </p>
              <p className="font-serif italic text-base sm:text-lg text-gray-600 max-w-2xl mx-auto mt-2">
                Poetry, short fiction, creative nonfiction, and reflective essays written by AMA Computer College Lipa Campus students.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {paginated.map((a) => (
                <article
                  key={a.id}
                  className="glass-panel rounded-xl p-6 sm:p-8 hover:border-[#7A1424] transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-[#7A1424] mb-3">
                      <span>Literary Work</span>
                      <span>{formatDate(a.published_at || a.created_at)}</span>
                    </div>
                    <Link to={`/article/${a.slug || a.id}`}>
                      <h2 className="font-serif font-black text-2xl sm:text-3xl text-[#20232A] hover:text-[#7A1424] transition mb-3">
                        {cleanEditorialText(a.title)}
                      </h2>
                    </Link>
                    <p className="font-serif italic text-base text-gray-700 leading-relaxed whitespace-pre-line line-clamp-5 bg-transparent p-4 border-l-4 border-[#7A1424]">
                      {cleanEditorialText(a.content || getSummary(a))}
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-gray-200 flex items-center justify-between text-xs">
                    <span className="font-bold text-[#20232A]">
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
