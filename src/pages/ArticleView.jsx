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
  User,
  TrendingUp,
  BookOpen,
  Maximize2,
  Minimize2,
  Printer,
  Type,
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
  const [readingMode, setReadingMode] = useState(false);
  const [fontScale, setFontScale] = useState(() => localStorage.getItem("bb_reader_font") || "md");

  const updateFontScale = (scale) => {
    setFontScale(scale);
    localStorage.setItem("bb_reader_font", scale);
  };

  const fontSizeClass = {
    sm: "text-sm sm:text-[15px] leading-[1.75]",
    md: "text-base sm:text-[17px] leading-[1.85]",
    lg: "text-lg sm:text-[19px] leading-[1.9]",
    xl: "text-xl sm:text-[21px] leading-[1.95]",
  }[fontScale] || "text-base sm:text-[17px] leading-[1.85]";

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
      <div className="min-h-screen bg-[#F5F3EF] flex flex-col">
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
      <div className="min-h-screen bg-[#F5F3EF] flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-6 py-20">
          <div className="bg-white border-2 border-[#20232A] p-8 text-center max-w-md">
            <Newspaper size={36} className="mx-auto text-[#7A1424] mb-3" />
            <h1 className="font-serif font-black text-2xl uppercase text-[#20232A] mb-2">
              Article Not Available
            </h1>
            <p className="text-sm text-gray-600 mb-6">
              This story may still be under editorial review, or it has been archived.
            </p>
            <Link
              to="/news"
              className="inline-block bg-[#7A1424] text-white px-5 py-2.5 text-xs font-bold uppercase tracking-widest"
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
    <div className="min-h-screen bg-[#F5F3EF] text-[#20232A] font-sans flex flex-col">
      {/* READING PROGRESS INDICATOR */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-transparent z-[60] pointer-events-none">
        <div
          className="h-full bg-[#A52A36] transition-[width] duration-100"
          style={{ width: `${readProgress}%` }}
        />
      </div>

      <Navbar />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-10 lg:py-12 flex-1 w-full">
        {/* TOP BREADCRUMB & READER CONTROLS TOOLBAR */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 sm:mb-6 pb-4 border-b border-gray-300 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/news?category=${encodeURIComponent(article.category || "All")}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:text-[#20232A] min-h-[36px]"
            >
              <ChevronLeft size={14} /> Back to {article.category || "News & Archives"}
            </Link>
            <span className="text-gray-300 hidden sm:inline">|</span>
            <Link
              to="/news"
              className="text-[11px] font-bold uppercase tracking-widest text-gray-500 hover:text-[#7A1424]"
            >
              All Archives
            </Link>
          </div>

          {/* READER TOOLS: FONT SIZE, READING MODE, PRINT */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center border border-gray-300 bg-white" title="Adjust reading font size">
              <span className="px-2 text-gray-400 hidden xs:inline-flex items-center">
                <Type size={13} />
              </span>
              {[
                { id: "sm", label: "A-" },
                { id: "md", label: "A" },
                { id: "lg", label: "A+" },
                { id: "xl", label: "A++" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateFontScale(opt.id)}
                  className={`px-2.5 py-1.5 text-[11px] font-bold transition min-h-[36px] ${
                    fontScale === opt.id
                      ? "bg-[#7A1424] text-white"
                      : "text-[#20232A] hover:bg-[#F5F3EF]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setReadingMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border transition min-h-[36px] ${
                readingMode
                  ? "bg-[#20232A] text-white border-[#20232A]"
                  : "bg-white text-[#20232A] border-gray-300 hover:border-[#7A1424]"
              }`}
            >
              {readingMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>{readingMode ? "Exit Focus" : "Reading Mode"}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border border-gray-300 bg-white text-[#20232A] hover:border-[#7A1424] transition min-h-[36px]"
              title="Print Edition"
            >
              <Printer size={13} /> Print
            </button>
          </div>
        </div>

        {/* RESPONSIVE GRID: CENTERED FOCUS MODE OR 12-COLUMN EDITORIAL LAYOUT */}
        <div className={readingMode ? "max-w-[74ch] mx-auto" : "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"}>
          {/* MAIN ARTICLE COLUMN */}
          <div className={`${readingMode ? "w-full" : "lg:col-span-8"} space-y-8 min-w-0`}>
            <article className="bg-white border-2 border-[#20232A] p-4 sm:p-8 lg:p-10 space-y-6 overflow-hidden">
              {/* CATEGORY, EDITORIAL APPROACH & FACT-CHECK */}
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/news?category=${encodeURIComponent(article.category || "News")}`}
                  className="bg-[#7A1424] text-white px-3 py-1 text-[10px] font-bold uppercase tracking-widest"
                >
                  {article.category || "News"}
                </Link>
                <span
                  className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border ${
                    isOpinion
                      ? "bg-amber-50 text-amber-900 border-amber-300"
                      : isLiterary
                      ? "bg-[#F5F3EF] text-[#7A1424] border-[#7A1424]/30"
                      : "bg-[#F5F3EF] text-[#20232A] border-gray-300"
                  }`}
                >
                  {isOpinion
                    ? "Opinion & Commentary"
                    : isLiterary
                    ? "Literary & Creative Work"
                    : "Verified News Reporting"}
                </span>
                {article.fact_check_status === "verified" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <ShieldCheck size={12} /> Fact-Checked
                  </span>
                )}
              </div>

              {/* HEADLINE & SUBHEADLINE */}
              <header className="space-y-4 border-b border-gray-200 pb-6">
                <h1 className="font-serif font-black text-2xl sm:text-4xl lg:text-5xl text-[#20232A] leading-[1.14] tracking-tight break-words">
                  {cleanEditorialText(article.title)}
                </h1>
                {validDeck && (
                  <p className="font-serif text-base sm:text-xl text-gray-600 leading-relaxed break-words">
                    {validDeck}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs text-gray-600">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <Link
                      to={`/author/${encodeURIComponent(article.author_name || "Editorial Staff")}`}
                      className="inline-flex items-center gap-1.5 font-bold text-[#20232A] hover:text-[#7A1424]"
                    >
                      <User size={13} className="text-[#7A1424]" />
                      {article.author_name || "Editorial Staff"}
                    </Link>
                    <span>Published {formatDate(article.published_at || article.created_at)}</span>
                    {article.updated_at && article.updated_at !== article.created_at && (
                      <span>Updated {formatDate(article.updated_at)}</span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {estimateReadingTime(article.content)}
                    </span>
                  </div>

                  {/* SOCIAL SHARING */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-gray-300 text-[10px] font-bold uppercase tracking-wider hover:border-[#7A1424]"
                    >
                      {copied ? <Check size={12} className="text-emerald-700" /> : <Share2 size={12} />}
                      {copied ? "Copied" : "Copy Link"}
                    </button>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 border border-gray-300 text-[10px] font-bold uppercase tracking-wider hover:border-[#7A1424]"
                    >
                      Facebook
                    </a>
                    <a
                      href={`https://twitter.com/intent/tweet?url=${shareUrl}&text=${shareTitle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 border border-gray-300 text-[10px] font-bold uppercase tracking-wider hover:border-[#7A1424]"
                    >
                      X
                    </a>
                  </div>
                </div>
              </header>

              {/* TRANSPARENT CORRECTION NOTICE IF PRESENT */}
              {corrections.length > 0 && (
                <div className="bg-amber-50 border-l-4 border-[#7A1424] p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] flex items-center gap-1.5">
                    <AlertOctagon size={14} /> Editorial Correction Notice
                  </p>
                  {corrections.map((c) => (
                    <p key={c.id} className="text-xs text-gray-800 leading-relaxed">
                      <strong>{formatDate(c.published_at || c.created_at)}:</strong> {c.summary} — {c.details}
                    </p>
                  ))}
                </div>
              )}

              {/* FEATURED IMAGE WITH CAPTION & PHOTOGRAPHER CREDIT */}
              {article.image_url && (
                <figure className="space-y-2">
                  <div
                    onClick={() => setLightboxImage(article.image_url)}
                    className="cursor-zoom-in bg-[#F5F3EF] border border-gray-200"
                  >
                    <SmartImage
                      src={article.image_url}
                      alt={article.image_caption || cleanEditorialText(article.title)}
                      mode="article"
                      fit="contain"
                      containerClassName="w-full max-h-[520px] bg-[#F5F3EF]"
                    />
                  </div>
                  {(article.image_caption || article.image_credit) && (
                    <figcaption className="text-xs text-gray-600 flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2">
                      <span>{article.image_caption}</span>
                      {article.image_credit && (
                        <span className="font-semibold text-[#20232A]">Photo: {article.image_credit}</span>
                      )}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* PULL QUOTE */}
              {article.pull_quote && (
                <blockquote className="my-6 bg-[#F5F3EF] border-l-4 border-[#7A1424] p-5 font-serif italic text-xl text-[#20232A] flex gap-3">
                  <Quote size={24} className="text-[#7A1424] shrink-0 mt-1" />
                  <span>&ldquo;{article.pull_quote}&rdquo;</span>
                </blockquote>
              )}

              {/* COMPLETE ARTICLE BODY (SUPPORTS BOTH SANITIZED HTML AND MARKDOWN/PLAIN TEXT) */}
              {contentIsHtml ? (
                <div
                  className={`prose-editorial space-y-4 max-w-[68ch] font-sans ${fontSizeClass} text-[#20232A] break-words [&_h2]:font-serif [&_h2]:font-black [&_h2]:text-xl sm:[&_h2]:text-2xl [&_h2]:text-[#7A1424] [&_h2]:pt-4 [&_h3]:font-serif [&_h3]:font-bold [&_h3]:text-lg sm:[&_h3]:text-xl [&_blockquote]:border-l-4 [&_blockquote]:border-[#7A1424] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:font-serif [&_ul]:list-disc [&_ul]:ml-5 [&_ol]:list-decimal [&_ol]:ml-5 [&_a]:text-[#7A1424] [&_a]:underline [&_img]:max-w-full [&_img]:h-auto`}
                  dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
                />
              ) : (
                <div
                  className={`space-y-5 max-w-[68ch] break-words ${
                    isLiterary
                      ? "font-serif italic text-base sm:text-xl leading-[2.0] text-[#20232A] whitespace-pre-line bg-[#F5F3EF]/60 p-4 sm:p-8 border-l-4 border-[#7A1424]"
                      : `font-sans ${fontSizeClass} text-[#20232A]`
                  }`}
                >
                  {blocks.map((block, idx) => {
                    if (block.type === "heading") {
                      return (
                        <h2 key={idx} className="font-serif font-black text-2xl text-[#7A1424] pt-4 not-italic">
                          {block.text}
                        </h2>
                      );
                    }
                    if (block.type === "quote") {
                      return (
                        <blockquote
                          key={idx}
                          className="border-l-4 border-[#7A1424] pl-5 py-2 my-4 font-serif italic text-lg text-gray-700 bg-[#F5F3EF]"
                        >
                          {renderInlineMarkdown(block.text)}
                        </blockquote>
                      );
                    }
                    if (block.type === "bullet") {
                      return (
                        <li key={idx} className="ml-5 list-disc">
                          {renderInlineMarkdown(block.text)}
                        </li>
                      );
                    }
                    if (block.type === "image") {
                      return (
                        <figure key={idx} className="my-4">
                          <SmartImage
                            src={block.url}
                            alt={block.alt}
                            mode="article"
                            fit="contain"
                            containerClassName="w-full max-h-[420px] bg-[#F5F3EF]"
                          />
                          {block.alt && <figcaption className="text-xs text-gray-500 mt-1 not-italic">{block.alt}</figcaption>}
                        </figure>
                      );
                    }
                    const isFirstPara =
                      !isLiterary && idx === blocks.findIndex((b) => b.type === "paragraph");
                    return (
                      <p key={idx} className={isFirstPara ? "editorial-dropcap" : ""}>
                        {renderInlineMarkdown(block.text)}
                      </p>
                    );
                  })}
                </div>
              )}

              {/* AUTHOR PROFILE BOX */}
              {article.author_name && (
                <div className="mt-8 p-5 bg-[#F5F3EF] border border-gray-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
                        className="px-2.5 py-1 bg-[#F5F3EF] border border-gray-300 text-[11px] font-semibold text-[#20232A] hover:border-[#7A1424]"
                      >
                        #{tag}
                      </Link>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 bg-[#F5F3EF] p-4 border border-gray-200">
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
                    className="bg-white border-2 border-[#20232A] p-4 hover:border-[#7A1424] transition"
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
                    className="bg-white border-2 border-[#20232A] p-4 hover:border-[#7A1424] transition text-right"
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

            {/* COMMENTS SECTION */}
            {article.sourceType === "article" && (
              <section className="bg-white border-2 border-[#20232A] p-6 sm:p-8 space-y-6">
                <h2 className="font-serif font-black text-xl uppercase text-[#20232A] flex items-center gap-2">
                  <MessageSquare size={18} className="text-[#7A1424]" /> Reader Discussion ({comments.length})
                </h2>

                <form onSubmit={handleCommentSubmit} className="space-y-3 bg-[#F5F3EF] p-4 border border-gray-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={commentForm.author_name}
                      onChange={(e) => setCommentForm({ ...commentForm, author_name: e.target.value })}
                      placeholder="Your Name *"
                      className="px-3 py-2 bg-white border border-gray-300 text-sm outline-none focus:border-[#7A1424]"
                    />
                    <input
                      type="email"
                      value={commentForm.author_email}
                      onChange={(e) => setCommentForm({ ...commentForm, author_email: e.target.value })}
                      placeholder="Email (optional, kept private)"
                      className="px-3 py-2 bg-white border border-gray-300 text-sm outline-none focus:border-[#7A1424]"
                    />
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={commentForm.content}
                    onChange={(e) => setCommentForm({ ...commentForm, content: e.target.value })}
                    placeholder="Share a respectful, constructive comment..."
                    className="w-full px-3 py-2 bg-white border border-gray-300 text-sm outline-none focus:border-[#7A1424]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] text-gray-500">
                      Comments are moderated to uphold respectful campus discourse.
                    </span>
                    <button
                      type="submit"
                      disabled={commentSubmitting}
                      className="px-5 py-2 bg-[#7A1424] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36]"
                    >
                      {commentSubmitting ? "Submitting..." : "Post Comment"}
                    </button>
                  </div>
                  {commentNotice && <p className="text-xs font-bold text-[#7A1424]">{commentNotice}</p>}
                </form>

                <div className="divide-y divide-gray-200">
                  {comments.map((c) => (
                    <div key={c.id} className="py-4">
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-[#20232A]">{c.author_name}</strong>
                        <span className="text-gray-400">{formatDate(c.created_at)}</span>
                      </div>
                      <p className="text-sm text-gray-700 mt-1 leading-relaxed">{c.content}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {!readingMode && (
            <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20 no-print">
            {/* RELATED STORIES */}
            {related.length > 0 && (
              <div className="bg-white border-2 border-[#20232A] p-5">
                <h2 className="font-serif font-black text-base uppercase tracking-wider text-[#20232A] border-b-2 border-[#7A1424] pb-2 mb-4 flex items-center gap-2">
                  <BookOpen size={15} className="text-[#7A1424]" /> Related in {article.category}
                </h2>
                <div className="divide-y divide-gray-200">
                  {related.map((rel) => (
                    <Link
                      key={rel.id}
                      to={`/article/${rel.slug || rel.id}`}
                      className="block py-3 first:pt-0 last:pb-0 group"
                    >
                      <h3 className="font-serif font-bold text-sm text-[#20232A] group-hover:text-[#7A1424] leading-snug">
                        {cleanEditorialText(rel.title)}
                      </h3>
                      <p className="text-[11px] text-gray-500 mt-1">
                        {formatDate(rel.published_at || rel.created_at)}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* MORE FROM AUTHOR */}
            {moreByAuthor.length > 0 && (
              <div className="bg-white border-2 border-[#20232A] p-5">
                <h2 className="font-serif font-black text-base uppercase tracking-wider text-[#20232A] border-b-2 border-[#20232A] pb-2 mb-4">
                  More by {article.author_name}
                </h2>
                <div className="divide-y divide-gray-200">
                  {moreByAuthor.map((item) => (
                    <Link
                      key={item.id}
                      to={`/article/${item.slug || item.id}`}
                      className="block py-3 first:pt-0 last:pb-0 group"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                        {item.category}
                      </span>
                      <h3 className="font-serif font-bold text-sm text-[#20232A] group-hover:text-[#7A1424] leading-snug">
                        {cleanEditorialText(item.title)}
                      </h3>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* MOST READ / TRENDING */}
            {trending.length > 0 && (
              <div className="bg-[#20232A] text-white p-5 border-2 border-[#20232A]">
                <h2 className="font-serif font-black text-base uppercase tracking-wider border-b border-white/15 pb-2 mb-4 flex items-center gap-2">
                  <TrendingUp size={15} className="text-[#A52A36]" /> Trending Campus Stories
                </h2>
                <ol className="space-y-3">
                  {trending.map((t, idx) => (
                    <li key={t.id} className="flex items-start gap-3">
                      <span className="font-serif font-black text-lg text-[#A52A36] leading-none">
                        {idx + 1}
                      </span>
                      <Link
                        to={`/article/${t.slug || t.id}`}
                        className="font-serif font-bold text-sm text-white hover:text-gray-300 leading-snug"
                      >
                        {cleanEditorialText(t.title)}
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </aside>
          )}
        </div>
      </main>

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
