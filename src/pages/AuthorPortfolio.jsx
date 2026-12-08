import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import { formatDate, cleanEditorialText, estimateReadingTime } from "../utils/editorial";
import { applyPageSeo } from "../utils/seo";
import { ChevronLeft, User, FileText } from "lucide-react";

export default function AuthorPortfolio() {
  const { name } = useParams();
  const decodedName = decodeURIComponent(name || "");
  const [articles, setArticles] = useState([]);
  const [boardProfile, setBoardProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    applyPageSeo({
      title: `${decodedName} — Contributor Portfolio`,
      description: `Published articles and campus journalism portfolio of ${decodedName} at The Binary Bulletin.`,
    });

    async function load() {
      setLoading(true);
      try {
        const [artRes, boardRes] = await Promise.all([
          supabase
            .from("articles")
            .select("*")
            .ilike("author_name", decodedName)
            .order("created_at", { ascending: false }),
          supabase
            .from("editorial_board_members")
            .select("*")
            .ilike("full_name", decodedName)
            .eq("is_verified", true)
            .maybeSingle(),
        ]);
        setArticles((artRes.data || []).filter((a) => !a.status || a.status === "published"));
        if (boardRes.data) setBoardProfile(boardRes.data);
      } catch (err) {
        console.error("Portfolio load error:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [decodedName]);

  return (
    <div className="min-h-screen bg-transparent text-[#20232A] font-sans flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full space-y-8">
        <Link
          to="/editorial-board"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#7A1424] hover:underline"
        >
          <ChevronLeft size={14} /> Editorial Board
        </Link>

        <header className="glass-panel rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {boardProfile?.photo_url ? (
            <SmartImage
              src={boardProfile.photo_url}
              alt={decodedName}
              mode="avatar"
              fit="cover"
              containerClassName="w-24 h-24 border-2 border-[#20232A] shrink-0"
            />
          ) : (
            <div className="w-24 h-24 bg-[#7A1424] text-white flex items-center justify-center shrink-0">
              <User size={36} />
            </div>
          )}
          <div className="text-center sm:text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#7A1424]">
              {boardProfile?.position || "Contributor Portfolio"}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15] text-[#1A1A1A] dark:text-[#EAEAEA] mt-1">
              {decodedName}
            </h1>
            {boardProfile?.bio && (
              <p className="text-sm text-gray-600 mt-2 max-w-2xl leading-relaxed">{boardProfile.bio}</p>
            )}
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mt-3">
              {articles.length} Published {articles.length === 1 ? "Article" : "Articles"}
            </p>
          </div>
        </header>

        {loading ? (
          <div className="glass-panel rounded-xl p-10 text-center font-serif italic text-gray-500">
            Loading contributor articles...
          </div>
        ) : articles.length === 0 ? (
          <div className="glass-panel rounded-xl p-10 text-center">
            <FileText size={32} className="mx-auto text-gray-300 mb-3" />
            <p className="font-serif text-gray-600">No published articles attributed to {decodedName} yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {articles.map((art) => (
              <Link
                key={art.id}
                to={`/article/${art.slug || art.id}`}
                className="glass-panel rounded-xl p-5 hover:border-[#7A1424] transition flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                    {art.category || "News"}
                  </span>
                  <h2 className="font-serif font-bold text-xl text-[#20232A] mt-1 leading-snug">
                    {cleanEditorialText(art.title)}
                  </h2>
                  {art.subheadline && (
                    <p className="text-xs text-gray-600 mt-2 line-clamp-2">{cleanEditorialText(art.subheadline)}</p>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mt-4 pt-3 border-t border-gray-100">
                  {formatDate(art.published_at || art.created_at)} &bull; {estimateReadingTime(art.content)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
