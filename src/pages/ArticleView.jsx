import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import ResponsiveModal from "../components/ResponsiveModal";
import {
  ChevronLeft,
  ChevronRight,
  Share2,
  Check,
  Clock,
  Newspaper,
  MessageSquare,
  X,
  ShieldCheck,
  Quote,
  AlertOctagon,
  ThumbsUp,
  Lightbulb,
  Sparkles,
  TrendingUp,
  BookOpen,
} from "lucide-react";
import {
  formatDate,
  estimateReadingTime,
  cleanEditorialText,
  isMetadataTagExcerpt,
  parseArticleBlocks,
  isOpinionSection,
  isPublishedPublicly,
  normalizeCategoryName,
  isHtmlContent,
  sanitizeArticleHtml,
  isYouTubeUrl,
  getYouTubeEmbedUrl,
} from "../utils/editorial";
import { checkTableExists } from "../utils/cmsService";
import { applyPageSeo } from "../utils/seo";

function renderInlineMarkdown(text) {
  if (!text) return text;
  const parts = String(text).split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const href = linkMatch[2];
      if (isYouTubeUrl(href)) {
        return (
          <div key={idx} className="my-4 aspect-video w-full bg-black border border-gray-300">
            <iframe
              src={getYouTubeEmbedUrl(href)}
              title={linkMatch[1] || "Embedded Video"}
              className="w-full h-full"
              allowFullScreen
            />
          </div>
        );
      }
      return (
        <a
          key={idx}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#7A1424] underline hover:text-[#A52A36]"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}

function getOrCreateSessionId() {
  let sid = localStorage.getItem("bb_reader_session_id");
  if (!sid) {
    sid = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem("bb_reader_session_id", sid);
  }
  return sid;
}

export default function ArticleView() {
  const { id } = useParams();
  const [article, setArticle] = useState(null);
  const [related, setRelated] = useState([]);
  const [moreByAuthor, setMoreByAuthor] = useState([]);
  const [trending, setTrending] = useState([]);
  const [prevArticle, setPrevArticle] = useState(null);
  const [nextArticle, setNextArticle] = useState(null);
  const [authorBio, setAuthorBio] = useState(null);
  const [comments, setComments] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [reactions, setReactions] = useState({ insightful: 0, informative: 0, inspiring: 0 });
  const [userReacted, setUserReacted] = useState({});

  const [commentForm, setCommentForm] = useState({
    author_name: "",
    author_email: "",
    content: "",
  });
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentNotice, setCommentNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [readProgress, setReadProgress] = useState(0);
  const [fontScale, setFontScale] = useState(() => localStorage.getItem("bb_reader_font") || "md");
  const updateFontScale = (scale) => {
    setFontScale(scale);
    localStorage.setItem("bb_reader_font", scale);
  };
  const [readerLayout, setReaderLayout] = useState(
    () => localStorage.getItem("bb_reader_layout") || "spread"
  );
  const toggleReaderLayout = (mode) => {
    setReaderLayout(mode);
    localStorage.setItem("bb_reader_layout", mode);
  };
  const spreadColumnClass =
    readerLayout === "single"
      ? "columns-1 max-w-3xl"
      : "columns-1 md:columns-2 lg:columns-3 md:gap-10 lg:gap-12 md:[column-rule:1px_solid_#E5E2DC] dark:md:[column-rule:1px_solid_#27272A]";
  const bodySizeClass =
    fontScale === "sm"
      ? "text-base sm:text-[17px] leading-[1.7]"
      : fontScale === "lg"
      ? "text-[19px] sm:text-[21px] leading-[1.8]"
      : "text-[18px] sm:text-[19px] leading-[1.75]";

  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [correctionForm, setCorrectionForm] = useState({
    correction_type: "clarification",
    summary: "",
    details: "",
    reported_by: "",
  });
  const [correctionNotice, setCorrectionNotice] = useState("");

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setReadProgress(0);
      } else {
        setReadProgress(Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    window.scrollTo(0, 0);
    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || "");
      let artData = null;

      if (isUuid) {
        const res = await supabase.from("articles").select("*").eq("id", id).maybeSingle();
        artData = res.data;
      } else {
        const res = await supabase.from("articles").select("*").eq("slug", id).maybeSingle();
        artData = res.data;
      }

      // Enforce public visibility: never expose drafts, pending, rejected, or archived articles
      if (artData && !isPublishedPublicly(artData)) {
        artData = null;
      }

      let sourceType = "article";
      if (!artData && isUuid) {
        const { data: annData } = await supabase
          .from("announcements")
          .select("*")
          .eq("id", id)
          .maybeSingle();
        if (annData) {
          artData = {
            ...annData,
            category: "Official Notice",
            author_name: annData.author_name || "Campus Administration",
          };
          sourceType = "announcement";
        }
      }

      if (artData) {
        const normalizedCategory = normalizeCategoryName(artData.category);
        const enriched = { ...artData, category: normalizedCategory, sourceType };
        setArticle(enriched);

        const cleanTitle = cleanEditorialText(artData.seo_title || artData.title);
        const cleanDesc =
          artData.seo_description ||
          cleanEditorialText(artData.subheadline || artData.excerpt || artData.content || "").slice(0, 155);

        applyPageSeo({
          title: cleanTitle,
          description: cleanDesc,
          image: artData.image_url,
          type: "article",
          publishedTime: artData.published_at || artData.created_at,
          modifiedTime: artData.updated_at || artData.published_at || artData.created_at,
          authorName: artData.author_name,
          section: normalizedCategory,
          tags: Array.isArray(artData.tags) ? artData.tags : [],
        });

        if (sourceType === "article") {
          supabase.rpc("increment_article_views", { target_article_id: artData.id }).then(() => {}, () => {});
          supabase.from("page_views").insert({ path: `/article/${artData.slug || artData.id}`, article_id: artData.id }).then(() => {}, () => {});

          const [commRes, hasCorr, hasReact, hasBoard] = await Promise.all([
            supabase
              .from("comments")
              .select("*")
              .eq("article_id", artData.id)
              .order("created_at", { ascending: false }),
            checkTableExists("corrections"),
            checkTableExists("article_reactions"),
            checkTableExists("editorial_board_members"),
          ]);

          setComments((commRes.data || []).filter((c) => !c.status || c.status === "approved"));

          if (hasCorr) {
            const { data: corrRows } = await supabase
              .from("corrections")
              .select("*")
              .eq("article_id", artData.id)
              .eq("status", "published")
              .order("published_at", { ascending: false });
            setCorrections(corrRows || []);
          }

          if (hasReact) {
            const { data: reactRows } = await supabase
              .from("article_reactions")
              .select("reaction_type, session_id")
              .eq("article_id", artData.id);
            const counts = { insightful: 0, informative: 0, inspiring: 0 };
            const sid = getOrCreateSessionId();
            const mine = {};
            (reactRows || []).forEach((r) => {
              if (counts[r.reaction_type] !== undefined) counts[r.reaction_type] += 1;
              if (r.session_id === sid) mine[r.reaction_type] = true;
            });
            setReactions(counts);
            setUserReacted(mine);
          }

          if (hasBoard && artData.author_name) {
            const { data: boardData } = await supabase
              .from("editorial_board_members")
              .select("full_name, position, bio, photo_url")
              .ilike("full_name", artData.author_name)
              .eq("is_verified", true)
              .maybeSingle();
            setAuthorBio(boardData || null);
          }
        }

        // Load all publicly published articles for Related, Author, Trending, and Prev/Next
        const { data: allArt } = await supabase
          .from("articles")
          .select("id, title, slug, category, author_name, image_url, views, created_at, published_at, status, scheduled_at")
          .order("created_at", { ascending: false });

        const pubList = (allArt || []).filter((a) => isPublishedPublicly(a));
        const others = pubList.filter((a) => a.id !== artData.id);

        setRelated(
          others
            .filter((a) => normalizeCategoryName(a.category).toLowerCase() === normalizedCategory.toLowerCase())
            .slice(0, 4)
        );
        setMoreByAuthor(
          artData.author_name
            ? others
                .filter((a) => (a.author_name || "").toLowerCase() === artData.author_name.toLowerCase())
                .slice(0, 3)
            : []
        );
        setTrending([...others].sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0)).slice(0, 4));

        const currentIndex = pubList.findIndex((a) => a.id === artData.id);
        setPrevArticle(currentIndex >= 0 && currentIndex < pubList.length - 1 ? pubList[currentIndex + 1] : null);
        setNextArticle(currentIndex > 0 ? pubList[currentIndex - 1] : null);
      } else {
        setArticle(null);
        applyPageSeo({ title: "Article Not Found" });
      }
    } catch (error) {
      console.error("Error loading publication data:", error);
      setArticle(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rawContent = article?.content || "";
  const contentIsHtml = useMemo(() => isHtmlContent(rawContent), [rawContent]);
  const sanitizedHtml = useMemo(
    () => (contentIsHtml ? sanitizeArticleHtml(rawContent) : ""),
    [contentIsHtml, rawContent]
  );
  const blocks = useMemo(
    () => (contentIsHtml ? [] : parseArticleBlocks(rawContent, { category: article?.category })),
    [contentIsHtml, rawContent, article?.category]
  );

  const validDeck = useMemo(() => {
    if (article?.subheadline) return cleanEditorialText(article.subheadline);
    if (article?.excerpt && !isMetadataTagExcerpt(article.excerpt)) {
      return cleanEditorialText(article.excerpt);
    }
    return "";
  }, [article]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleReaction = async (reactionType) => {
    if (!article?.id || userReacted[reactionType]) return;
    const sid = getOrCreateSessionId();
    setUserReacted((prev) => ({ ...prev, [reactionType]: true }));
    setReactions((prev) => ({ ...prev, [reactionType]: (prev[reactionType] || 0) + 1 }));
    try {
      const hasTable = await checkTableExists("article_reactions");
      if (hasTable) {
        await supabase.from("article_reactions").insert([
          { article_id: article.id, reaction_type: reactionType, session_id: sid },
        ]);
      }
    } catch {
      // Ignore duplicate constraint errors
    }
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!commentForm.author_name.trim() || !commentForm.content.trim()) return;
    setCommentSubmitting(true);
    setCommentNotice("");
    try {
      const { error } = await supabase.from("comments").insert([
        {
          article_id: article.id,
          author_name: commentForm.author_name.trim(),
          author_email: commentForm.author_email.trim() || null,
          content: commentForm.content.trim(),
          status: "pending",
        },
      ]);
      if (error) throw error;
      setCommentForm({ author_name: "", author_email: "", content: "" });
      setCommentNotice("Thank you. Your comment has been submitted for editorial moderation.");
    } catch {
      setCommentNotice("Unable to submit comment right now. Please try again later.");
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleCorrectionSubmit = async (e) => {
    e.preventDefault();
    if (!correctionForm.summary.trim() || !correctionForm.details.trim()) return;
    try {
      const hasCorr = await checkTableExists("corrections");
      if (hasCorr) {
        await supabase.from("corrections").insert([
          {
            article_id: article.id,
            article_title: cleanEditorialText(article.title),
            correction_type: correctionForm.correction_type,
            summary: correctionForm.summary.trim(),
            details: correctionForm.details.trim(),
            reported_by: correctionForm.reported_by.trim() || "Campus Reader",
            status: "pending",
          },
        ]);
      }
      setCorrectionNotice("Thank you. Your feedback has been sent to the Corrections Desk for verification.");
      setCorrectionForm({ correction_type: "clarification", summary: "", details: "", reported_by: "" });
    } catch {
      setCorrectionNotice("Unable to submit correction request right now.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center font-serif italic text-gray-500">
          Loading dispatch...
        </div>
        <Footer />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] p-8 text-center max-w-md shadow-lg">
            <Newspaper size={36} className="mx-auto text-[#7A1324] dark:text-[#E06C75] mb-3" />
            <h1 className="font-serif font-bold text-2xl text-[#1A1A1A] dark:text-white mb-2">
              Article Not Available
            </h1>
            <p className="text-sm text-[#55524C] dark:text-[#A3A3A3] mb-6">
              This story may still be under editorial review, or it has been archived.
            </p>
            <Link
              to="/news"
              className="inline-block rounded-lg bg-[#7A1324] hover:bg-[#5E0E1B] text-white px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Browse Digital Archives
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isOpinion = isOpinionSection(article.category);
  const isLiterary = article.category?.toLowerCase() === "literary";
  const shareUrl = encodeURIComponent(window.location.href);
  const shareTitle = encodeURIComponent(cleanEditorialText(article.title));

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans flex flex-col">
      {/* STICKY 2PX READING PROGRESS INDICATOR */}
      <div className="fixed top-0 left-0 right-0 h-0.5 bg-transparent z-[60] pointer-events-none" aria-hidden="true">
        <div
          id="bb-read-progress"
          data-native-scroll="true"
          className="h-full w-full bg-[#7A1324] origin-left"
          style={
            typeof CSS !== "undefined" && CSS.supports?.("animation-timeline", "scroll()")
              ? undefined
              : { transform: `scaleX(${readProgress / 100})` }
          }
        />
      </div>

      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12 flex-1 w-full">
        {/* TOP BREADCRUMB */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-3 border-b border-[#E5E2DC] dark:border-neutral-800 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/news?category=${encodeURIComponent(article.category || "All")}`}
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4 min-h-[36px]"
            >
              <ChevronLeft size={14} /> Back to {article.category || "News & Archives"}
            </Link>
            <span className="text-[#E5E2DC] dark:text-neutral-800 hidden sm:inline">|</span>
            <Link
              to="/news"
              className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] hover:text-[#7A1324]"
            >
              All Archives
            </Link>
          </div>
        </div>

        {/* FULL-WIDTH EDITORIAL HEADER & HERO MEDIA (max-w-5xl) */}
        <article className="space-y-8 overflow-hidden">
          <header className="space-y-4">
            {/* CATEGORY & EYEBROW */}
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <Link
                to={`/news?category=${encodeURIComponent(article.category || "News")}`}
                className="rounded-full bg-[#7A1324] text-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              >
                {article.category || "News"}
              </Link>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider border ${
                  isOpinion
                    ? "bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                    : isLiterary
                    ? "bg-transparent text-[#7A1324] dark:text-[#E06C75] border-[#7A1324]/30"
                    : "bg-transparent text-[#1A1A1A] dark:text-[#EAEAEA] border-[#E5E2DC] dark:border-neutral-800"
                }`}
              >
                {isOpinion
                  ? "Opinion & Commentary"
                  : isLiterary
                  ? "Literary & Creative Work"
                  : "Verified News Reporting"}
              </span>
              {article.fact_check_status === "verified" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <ShieldCheck size={12} /> Fact-Checked
                </span>
              )}
            </div>

            {/* HEADLINE & ITALIC DECK */}
            <h1 className="font-serif font-black text-3xl sm:text-4xl lg:text-5xl text-[#1A1A1A] dark:text-[#EAEAEA] leading-[1.15] tracking-tight break-words">
              {cleanEditorialText(article.title)}
            </h1>
            {validDeck && (
              <p className="font-serif italic text-lg sm:text-xl text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed break-words">
                {validDeck}
              </p>
            )}

            {/* HORIZONTAL BYLINE & READER CONTROLS BAR */}
            <div className="border-y border-[#E5E2DC] dark:border-neutral-800 py-3.5 my-6 flex flex-wrap items-center justify-between gap-4 no-print">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link
                  to={`/author/${encodeURIComponent(article.author_name || "Editorial Staff")}`}
                  className="inline-flex items-center gap-2.5 group min-w-0"
                >
                  {authorBio?.photo_url ? (
                    <img
                      src={authorBio.photo_url}
                      alt={article.author_name}
                      className="w-8 h-8 rounded-full object-cover border border-[#E5E2DC] dark:border-neutral-800 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#7A1324] text-white font-serif font-black text-xs flex items-center justify-center shrink-0">
                      {(article.author_name || "E").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="font-sans font-bold text-xs sm:text-sm text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75]">
                    {article.author_name || "Editorial Staff"}
                  </span>
                </Link>

                <span className="font-mono text-xs text-[#76726B] dark:text-[#A3A3A3]">
                  {formatDate(article.published_at || article.created_at)}
                </span>
                {article.updated_at && article.updated_at !== article.created_at && (
                  <span className="font-mono text-xs text-[#76726B] dark:text-[#A3A3A3]">
                    Updated {formatDate(article.updated_at)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#76726B] dark:text-[#A3A3A3]">
                  <Clock size={12} /> {estimateReadingTime(article.content)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* LAYOUT SWITCHER (WEB / SPREAD) */}
                <div className="inline-flex border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E]">
                  {[
                    { id: "single", label: "WEB" },
                    { id: "spread", label: "SPREAD" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleReaderLayout(opt.id)}
                      className={`px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
                        readerLayout === opt.id
                          ? "bg-[#7A1324] text-white"
                          : "text-[#1A1A1A] dark:text-[#EAEAEA] hover:bg-[#FAF9F6] dark:hover:bg-[#262626]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* FONT SIZE SWITCHER (A- / A / A+) */}
                <div className="inline-flex border border-[#E5E2DC] dark:border-neutral-800 bg-white dark:bg-[#1E1E1E]">
                  {[
                    { id: "sm", label: "A-" },
                    { id: "md", label: "A" },
                    { id: "lg", label: "A+" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateFontScale(opt.id)}
                      className={`px-2.5 py-1 font-mono text-xs transition-colors ${
                        fontScale === opt.id
                          ? "bg-[#7A1324] text-white font-bold"
                          : "text-[#1A1A1A] dark:text-[#EAEAEA] hover:bg-[#FAF9F6] dark:hover:bg-[#262626]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* SHARE BUTTONS */}
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] transition-colors"
                >
                  {copied ? <Check size={12} className="text-emerald-600" /> : <Share2 size={12} />}
                  {copied ? "Copied" : "Copy Link"}
                </button>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] transition-colors"
                >
                  Facebook
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?url=${shareUrl}&text=${shareTitle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 border border-[#E5E2DC] dark:border-neutral-800 font-mono text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#7A1324] transition-colors"
                >
                  X
                </a>
              </div>
            </div>
          </header>

          {/* HERO PHOTOGRAPH (WIDE 16:9) */}
          {article.image_url && (
            <figure className="space-y-2.5">
              <div
                onClick={() => setLightboxImage(article.image_url)}
                className="cursor-zoom-in aspect-[16/9] w-full overflow-hidden bg-[#1A1A1A] border border-[#E5E2DC] dark:border-neutral-800"
              >
                <SmartImage
                  src={article.image_url}
                  alt={article.image_caption || cleanEditorialText(article.title)}
                  mode="card"
                  fit="cover"
                  containerClassName="w-full h-full bg-[#1A1A1A]"
                  className="w-full h-full object-cover object-center"
                />
              </div>
              {(article.image_caption || article.image_credit) && (
                <figcaption className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3] flex flex-wrap justify-between gap-2 pb-3 border-b border-[#E5E2DC] dark:border-neutral-800">
                  <span className="font-serif italic">{article.image_caption}</span>
                  {article.image_credit && (
                    <span className="font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">Photo: {article.image_credit}</span>
                  )}
                </figcaption>
              )}
            </figure>
          )}

          {/* TRANSPARENT CORRECTION NOTICE IF PRESENT */}
          {corrections.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border-l-4 border-[#7A1324] p-4 space-y-1">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] flex items-center gap-1.5">
                <AlertOctagon size={14} /> Editorial Correction Notice
              </p>
              {corrections.map((c) => (
                <p key={c.id} className="text-xs text-[#1A1A1A] dark:text-[#EAEAEA] leading-relaxed">
                  <strong>{formatDate(c.published_at || c.created_at)}:</strong> {c.summary} — {c.details}
                </p>
              ))}
            </div>
          )}

          {/* PULL QUOTE */}
          {article.pull_quote && (
            <blockquote className="my-6 bg-transparent border-l-4 border-[#7A1324] pl-5 py-2 font-serif italic text-xl text-[#1A1A1A] dark:text-[#EAEAEA] flex gap-3">
              <Quote size={24} className="text-[#7A1324] shrink-0 mt-1" />
              <span>&ldquo;{article.pull_quote}&rdquo;</span>
            </blockquote>
          )}

          {/* MULTI-COLUMN NEWSPAPER ARTICLE BODY (Single-Column Web vs Broadsheet Spread) */}
          {contentIsHtml ? (
            <div
              className={`prose-editorial ${spreadColumnClass} font-sans ${bodySizeClass} text-[#1A1A1A] dark:text-[#EAEAEA] break-words [&_p]:mb-5 [&_p:first-of-type]:first-letter:text-5xl [&_p:first-of-type]:first-letter:font-serif [&_p:first-of-type]:first-letter:font-black [&_p:first-of-type]:first-letter:text-[#7A1324] [&_p:first-of-type]:first-letter:float-left [&_p:first-of-type]:first-letter:mr-3 [&_p:first-of-type]:first-letter:leading-none [&_h2]:font-serif [&_h2]:font-black [&_h2]:text-2xl [&_h2]:tracking-tight [&_h2]:text-[#7A1324] dark:[&_h2]:text-[#E06C75] [&_h2]:pt-4 [&_h2]:mb-3 [&_h2]:break-after-avoid [&_h3]:font-serif [&_h3]:font-bold [&_h3]:text-lg [&_h3]:break-after-avoid [&_h3]:mb-2 [&_blockquote]:border-l-4 [&_blockquote]:border-[#7A1324] [&_blockquote]:pl-4 [&_blockquote]:my-6 [&_blockquote]:italic [&_blockquote]:font-serif [&_blockquote]:text-xl [&_blockquote]:break-inside-avoid [&_ul]:list-disc [&_ul]:ml-5 [&_ul]:mb-5 [&_ul]:break-inside-avoid [&_ol]:list-decimal [&_ol]:ml-5 [&_ol]:mb-5 [&_ol]:break-inside-avoid [&_figure]:break-inside-avoid [&_figure]:my-5 [&_a]:text-[#7A1324] dark:[&_a]:text-[#E06C75] [&_a]:underline [&_a]:underline-offset-4 [&_img]:max-w-full [&_img]:h-auto [&_img]:object-contain`}
              dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
            />
          ) : (
            <div
              className={`${spreadColumnClass} break-words ${
                isLiterary
                  ? "font-serif italic text-lg sm:text-xl leading-[2.0] text-[#1A1A1A] dark:text-[#EAEAEA] whitespace-pre-line bg-[#FAF9F6] dark:bg-[#18181B] p-5 sm:p-8 border-l-4 border-[#7A1324]"
                  : `font-sans ${bodySizeClass} text-[#1A1A1A] dark:text-[#EAEAEA]`
              }`}
            >
              {blocks.map((block, idx) => {
                if (block.type === "heading") {
                  return (
                    <h2 key={idx} className="font-serif font-black text-2xl text-[#7A1324] dark:text-[#E06C75] pt-4 mb-3 not-italic break-after-avoid">
                      {block.text}
                    </h2>
                  );
                }
                if (block.type === "quote") {
                  return (
                    <blockquote
                      key={idx}
                      className="border-l-4 border-[#7A1324] pl-4 py-1 my-6 font-serif italic text-lg text-[#4A4742] dark:text-[#B5B5B5] break-inside-avoid"
                    >
                      {renderInlineMarkdown(block.text)}
                    </blockquote>
                  );
                }
                if (block.type === "bullet") {
                  return (
                    <li key={idx} className="ml-5 mb-2 list-disc break-inside-avoid">
                      {renderInlineMarkdown(block.text)}
                    </li>
                  );
                }
                if (block.type === "image") {
                  return (
                    <figure key={idx} className="my-5 break-inside-avoid">
                      <SmartImage
                        src={block.url}
                        alt={block.alt}
                        mode="article"
                        fit="contain"
                        containerClassName="w-full max-h-[420px] bg-transparent"
                      />
                      {block.alt && <figcaption className="font-mono text-xs text-[#76726B] dark:text-[#A3A3A3] mt-1.5 not-italic">{block.alt}</figcaption>}
                    </figure>
                  );
                }
                const isFirstPara =
                  !isLiterary && idx === blocks.findIndex((b) => b.type === "paragraph");
                return (
                  <p
                    key={idx}
                    className={`mb-5 ${
                      isFirstPara
                        ? "first-letter:text-5xl first-letter:font-serif first-letter:font-black first-letter:text-[#7A1324] first-letter:float-left first-letter:mr-3 first-letter:leading-none"
                        : ""
                    }`}
                  >
                    {renderInlineMarkdown(block.text)}
                  </p>
                );
              })}
            </div>
          )}

              {/* AUTHOR PROFILE BOX */}
              {article.author_name && (
                <div className="mt-8 p-5 bg-transparent border border-gray-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {authorBio?.photo_url ? (
                      <SmartImage
                        src={authorBio.photo_url}
                        alt={article.author_name}
                        mode="avatar"
                        fit="cover"
                        containerClassName="w-12 h-12 border border-[#20232A] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 bg-[#7A1424] text-white flex items-center justify-center font-serif font-black text-lg shrink-0">
                        {article.author_name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                        {authorBio?.position || "Publication Contributor"}
                      </p>
                      <Link
                        to={`/author/${encodeURIComponent(article.author_name)}`}
                        className="font-serif font-bold text-base text-[#20232A] hover:text-[#7A1424]"
                      >
                        {article.author_name}
                      </Link>
                      {authorBio?.bio && (
                        <p className="text-xs text-gray-600 mt-1">{authorBio.bio}</p>
                      )}
                    </div>
                  </div>
                  <Link
                    to={`/author/${encodeURIComponent(article.author_name)}`}
                    className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] hover:underline shrink-0"
                  >
                    More from Author &rarr;
                  </Link>
                </div>
              )}

              {/* TAGS, REACTIONS & CORRECTION BUTTON */}
              <div className="pt-6 border-t border-gray-200 space-y-5">
                {Array.isArray(article.tags) && article.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Tags:</span>
                    {article.tags.map((tag) => (
                      <Link
                        key={tag}
                        to={`/news?q=${encodeURIComponent(tag)}`}
                        className="px-2.5 py-1 bg-transparent border border-gray-300 text-[11px] font-semibold text-[#20232A] hover:border-[#7A1424]"
                      >
                        #{tag}
                      </Link>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 bg-transparent p-4 border border-gray-200">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 mr-1">
                      Reader Reaction:
                    </span>
                    {[
                      { key: "informative", label: "Informative", icon: <Lightbulb size={13} /> },
                      { key: "insightful", label: "Insightful", icon: <ThumbsUp size={13} /> },
                      { key: "inspiring", label: "Inspiring", icon: <Sparkles size={13} /> },
                    ].map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => handleReaction(r.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border transition ${
                          userReacted[r.key]
                            ? "bg-[#7A1424] text-white border-[#7A1424]"
                            : "bg-white text-[#20232A] border-gray-300 hover:border-[#7A1424]"
                        }`}
                      >
                        {r.icon} {r.label} ({reactions[r.key] || 0})
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCorrectionModalOpen(true)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7A1424] hover:underline"
                  >
                    <AlertOctagon size={13} /> Report Error / Request Correction
                  </button>
                </div>
              </div>
            </article>

            {/* PREVIOUS / NEXT ARTICLE NAVIGATION */}
            {(prevArticle || nextArticle) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {prevArticle ? (
                  <Link
                    to={`/article/${prevArticle.slug || prevArticle.id}`}
                    className="glass-panel rounded-xl p-4 hover:border-[#7A1424] transition"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500 flex items-center gap-1">
                      <ChevronLeft size={12} /> Previous Story
                    </span>
                    <p className="font-serif font-bold text-sm text-[#20232A] mt-1 line-clamp-2">
                      {cleanEditorialText(prevArticle.title)}
                    </p>
                  </Link>
                ) : (
                  <div />
                )}
                {nextArticle && (
                  <Link
                    to={`/article/${nextArticle.slug || nextArticle.id}`}
                    className="glass-panel rounded-xl p-4 hover:border-[#7A1424] transition text-right"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500 inline-flex items-center gap-1">
                      Next Story <ChevronRight size={12} />
                    </span>
                    <p className="font-serif font-bold text-sm text-[#20232A] mt-1 line-clamp-2">
                      {cleanEditorialText(nextArticle.title)}
                    </p>
                  </Link>
                )}
              </div>
            )}

            {/* MORE BY AUTHOR (BELOW AUTHOR BIO IN RIGHT COLUMN) */}
            {moreByAuthor.length > 0 && (
              <div className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-neutral-800 p-5">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-[#EAEAEA] border-b border-[#7A1324] pb-2 mb-4">
                  More by {article.author_name}
                </h2>
                <div className="divide-y divide-[#E5E2DC] dark:divide-neutral-800">
                  {moreByAuthor.map((item) => (
                    <Link
                      key={item.id}
                      to={`/article/${item.slug || item.id}`}
                      className="block py-3 first:pt-0 last:pb-0 group"
                    >
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75]">
                        {item.category}
                      </span>
                      <h3 className="font-serif font-bold tracking-tight text-sm text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] leading-snug">
                        {cleanEditorialText(item.title)}
                      </h3>
                    </Link>
                  ))}
                </div>
              </div>
            )}

        {/* RELATED STORIES IN SAME SECTION */}
        {related.length > 0 && (
          <section className="mt-14 pt-8 border-t border-[#E5E2DC] dark:border-neutral-800 space-y-5">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] flex items-center gap-2">
              <BookOpen size={15} /> More in {article.category || "News"}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E5E2DC] dark:divide-neutral-800">
              {related.slice(0, 3).map((rel) => (
                <Link
                  key={rel.id}
                  to={`/article/${rel.slug || rel.id}`}
                  className="py-4 md:py-0 md:px-5 first:pt-0 md:first:pl-0 last:pb-0 md:last:pr-0 group block"
                >
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                    {formatDate(rel.published_at || rel.created_at)}
                  </span>
                  <h3 className="font-serif font-bold tracking-tight text-base text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] leading-snug mt-1">
                    {cleanEditorialText(rel.title)}
                  </h3>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* FULL-WIDTH READER COMMENTS BELOW THE TWO-COLUMN SPREAD */}
        {article.sourceType === "article" && (
          <section className="max-w-4xl mx-auto mt-14 pt-10 border-t border-[#E5E2DC] dark:border-neutral-800 space-y-6">
            <h2 className="font-serif font-black text-2xl tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA] flex items-center gap-2">
              <MessageSquare size={20} className="text-[#7A1324] dark:text-[#E06C75]" /> Reader Discussion ({comments.length})
            </h2>

            <form onSubmit={handleCommentSubmit} className="space-y-3 bg-white dark:bg-[#1E1E1E] p-5 border border-[#E5E2DC] dark:border-neutral-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={commentForm.author_name}
                  onChange={(e) => setCommentForm({ ...commentForm, author_name: e.target.value })}
                  placeholder="Your Name *"
                  className="px-3 py-2 bg-transparent border border-[#E5E2DC] dark:border-neutral-700 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] outline-none focus:border-[#7A1324]"
                />
                <input
                  type="email"
                  value={commentForm.author_email}
                  onChange={(e) => setCommentForm({ ...commentForm, author_email: e.target.value })}
                  placeholder="Email (optional, kept private)"
                  className="px-3 py-2 bg-transparent border border-[#E5E2DC] dark:border-neutral-700 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] outline-none focus:border-[#7A1324]"
                />
              </div>
              <textarea
                rows={3}
                required
                value={commentForm.content}
                onChange={(e) => setCommentForm({ ...commentForm, content: e.target.value })}
                placeholder="Share a respectful, constructive comment..."
                className="w-full px-3 py-2 bg-transparent border border-[#E5E2DC] dark:border-neutral-700 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] outline-none focus:border-[#7A1324]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3]">
                  Comments are moderated to uphold respectful campus discourse.
                </span>
                <button
                  type="submit"
                  disabled={commentSubmitting}
                  className="px-5 py-2 bg-[#7A1324] text-white font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#A52A36] transition-colors"
                >
                  {commentSubmitting ? "Submitting..." : "Post Comment"}
                </button>
              </div>
              {commentNotice && <p className="text-xs font-bold text-[#7A1324] dark:text-[#E06C75]">{commentNotice}</p>}
            </form>

            <div className="divide-y divide-[#E5E2DC] dark:divide-neutral-800">
              {comments.map((c) => (
                <div key={c.id} className="py-4">
                  <div className="flex items-center justify-between text-xs">
                    <strong className="text-[#1A1A1A] dark:text-[#EAEAEA]">{c.author_name}</strong>
                    <span className="font-mono text-[#76726B] dark:text-[#A3A3A3]">{formatDate(c.created_at)}</span>
                  </div>
                  <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] mt-1 leading-relaxed">{c.content}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* SEPARATE FULL-WIDTH 'TRENDING ON CAMPUS' BAND (BELOW THE TWO-COLUMN FOLD) */}
      {trending.length > 0 && (
        <section
          aria-label="Trending on Campus"
          className="border-y border-[#E5E2DC] dark:border-neutral-800 bg-[#F3F1EC] dark:bg-[#18181B] py-10 sm:py-12 no-print"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] dark:border-neutral-800 pb-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] flex items-center gap-2">
                <TrendingUp size={15} /> Trending on Campus
              </h2>
              <Link
                to="/news"
                className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] hover:text-[#7A1324]"
              >
                All Stories &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC] dark:divide-neutral-800">
              {trending.slice(0, 4).map((t, idx) => (
                <Link
                  key={t.id}
                  to={`/article/${t.slug || t.id}`}
                  className="py-5 sm:py-0 sm:px-5 first:pt-0 sm:first:pl-0 last:pb-0 sm:last:pr-0 group flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="font-mono font-bold text-2xl sm:text-3xl text-[#7A1324] dark:text-[#E06C75] leading-none tabular-nums shrink-0">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 space-y-1.5">
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                        {t.category || "Campus News"}
                      </span>
                      <h3 className="font-serif font-bold tracking-tight text-base text-[#1A1A1A] dark:text-[#EAEAEA] group-hover:text-[#7A1324] dark:group-hover:text-[#E06C75] group-hover:underline underline-offset-4 leading-snug line-clamp-3">
                        {cleanEditorialText(t.title)}
                      </h3>
                    </div>
                  </div>
                  <p className="font-mono text-[10px] text-[#76726B] dark:text-[#A3A3A3] pl-10">
                    {estimateReadingTime(t.content)} &bull; {Number(t.views || 0).toLocaleString()} reads
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* LIGHTBOX */}
      {lightboxImage && (
        <div
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 text-white p-2 hover:bg-white/10"
            aria-label="Close full resolution preview"
          >
            <X size={24} />
          </button>
          <img src={lightboxImage} alt="Full resolution preview" className="max-h-[90vh] max-w-full object-contain" />
        </div>
      )}

      {/* CORRECTION REQUEST MODAL */}
      <ResponsiveModal
        open={correctionModalOpen}
        onClose={() => setCorrectionModalOpen(false)}
        title="Submit Feedback or Correction Request"
      >
        <form onSubmit={handleCorrectionSubmit} className="space-y-4">
          <p className="text-xs text-gray-600">
            Article: <strong>{cleanEditorialText(article.title)}</strong>
          </p>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">Issue Type</label>
            <select
              value={correctionForm.correction_type}
              onChange={(e) => setCorrectionForm({ ...correctionForm, correction_type: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm bg-white"
            >
              <option value="factual_error">Factual Inaccuracy</option>
              <option value="attribution">Name / Source Attribution</option>
              <option value="clarification">Clarification Needed</option>
              <option value="typo">Typographical Error</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">Your Name (Optional)</label>
            <input
              type="text"
              value={correctionForm.reported_by}
              onChange={(e) => setCorrectionForm({ ...correctionForm, reported_by: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">Summary *</label>
            <input
              type="text"
              required
              value={correctionForm.summary}
              onChange={(e) => setCorrectionForm({ ...correctionForm, summary: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">Details &amp; Source *</label>
            <textarea
              rows={3}
              required
              value={correctionForm.details}
              onChange={(e) => setCorrectionForm({ ...correctionForm, details: e.target.value })}
              className="w-full border-2 border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          {correctionNotice && <p className="text-xs font-bold text-[#7A1424]">{correctionNotice}</p>}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCorrectionModalOpen(false)}
              className="px-4 py-2 border border-gray-300 text-xs font-bold uppercase"
            >
              Close
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#7A1424] text-white text-xs font-bold uppercase tracking-widest"
            >
              Submit to Corrections Desk
            </button>
          </div>
        </form>
      </ResponsiveModal>

      <Footer />
    </div>
  );
}
