import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { formatDate, PUBLICATION } from "../utils/editorial";
import { checkTableExists } from "../utils/cmsService";
import { applyPageSeo } from "../utils/seo";
import { AlertOctagon, CheckCircle2 } from "lucide-react";

export default function CorrectionsPage() {
  const [corrections, setCorrections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    applyPageSeo({
      title: "Corrections & Clarifications Desk",
      description: `Transparent editorial corrections and clarifications published by ${PUBLICATION.name}.`,
    });

    async function load() {
      setLoading(true);
      try {
        const hasTable = await checkTableExists("corrections");
        if (hasTable) {
          const { data } = await supabase
            .from("corrections")
            .select("*")
            .eq("status", "published")
            .order("published_at", { ascending: false });
          setCorrections(data || []);
        }
      } catch (err) {
        console.error("Corrections load error:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full space-y-8">
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 shadow-sm">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-2">
            Journalistic Accountability
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-[#1A1A1A] dark:text-[#EAEAEA]">
            Corrections Desk
          </h1>
          <p className="font-sans text-sm sm:text-base text-[#55524C] dark:text-[#A3A3A3] mt-3 leading-relaxed max-w-3xl">
            {PUBLICATION.name} is committed to accuracy and transparency. When an error is identified in our reporting, we correct it promptly and log the clarification here.
          </p>
        </header>

        {loading ? (
          <div className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 p-10 text-center font-serif italic text-[#76726B] dark:text-[#A3A3A3]">
            Loading published corrections...
          </div>
        ) : corrections.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 p-10 text-center space-y-3">
            <CheckCircle2 size={36} className="mx-auto text-emerald-600" />
            <h2 className="font-serif font-bold text-xl text-[#1A1A1A] dark:text-[#EAEAEA]">
              No Active Correction Notices
            </h2>
            <p className="text-sm text-[#55524C] dark:text-[#A3A3A3] max-w-md mx-auto">
              If you spot a factual inaccuracy, misspelled name, or attribution error in any article, please use the &ldquo;Report Error&rdquo; link on that article or{" "}
              <Link to="/contact" className="text-[#7A1324] dark:text-[#E06C75] font-bold underline">
                contact our editorial desk
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {corrections.map((c) => (
              <article key={c.id} className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 space-y-2.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-widest bg-[#7A1324] text-white px-3 py-0.5">
                    <AlertOctagon size={12} /> {c.correction_type.replace(/_/g, " ")}
                  </span>
                  <span className="font-mono text-xs text-[#76726B] dark:text-[#A3A3A3]">{formatDate(c.published_at || c.created_at)}</span>
                </div>
                <h2 className="font-serif font-bold text-xl text-[#1A1A1A] dark:text-[#EAEAEA]">{c.article_title}</h2>
                <p className="text-sm font-semibold text-[#7A1324] dark:text-[#E06C75]">{c.summary}</p>
                <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">{c.details}</p>
                {c.article_id && (
                  <Link
                    to={`/article/${c.article_id}`}
                    className="inline-block font-mono text-xs font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline pt-1"
                  >
                    View Updated Article &rarr;
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
