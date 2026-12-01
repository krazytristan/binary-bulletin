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
    <div className="min-h-screen bg-[#F5F3EF] text-[#20232A] font-sans flex flex-col">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex-1 w-full space-y-8">
        <header className="border-b-4 border-[#20232A] pb-6">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7A1424] mb-2">
            Journalistic Accountability
          </p>
          <h1 className="font-serif font-black text-4xl sm:text-5xl uppercase text-[#20232A]">
            Corrections Desk
          </h1>
          <p className="font-serif text-base text-gray-600 mt-3 leading-relaxed">
            {PUBLICATION.name} is committed to accuracy and transparency. When an error is identified in our reporting, we correct it promptly and log the clarification here.
          </p>
        </header>

        {loading ? (
          <div className="bg-white border-2 border-[#20232A] p-10 text-center font-serif italic text-gray-500">
            Loading published corrections...
          </div>
        ) : corrections.length === 0 ? (
          <div className="bg-white border-2 border-[#20232A] p-10 text-center space-y-3">
            <CheckCircle2 size={36} className="mx-auto text-emerald-700" />
            <h2 className="font-serif font-bold text-xl text-[#20232A]">
              No Active Correction Notices
            </h2>
            <p className="text-sm text-gray-600 max-w-md mx-auto">
              If you spot a factual inaccuracy, misspelled name, or attribution error in any article, please use the &ldquo;Report Error&rdquo; link on that article or{" "}
              <Link to="/contact" className="text-[#7A1424] font-bold underline">
                contact our editorial desk
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {corrections.map((c) => (
              <article key={c.id} className="bg-white border-2 border-[#20232A] p-6 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest bg-[#7A1424] text-white px-2.5 py-0.5">
                    <AlertOctagon size={12} /> {c.correction_type.replace(/_/g, " ")}
                  </span>
                  <span className="text-xs text-gray-500">{formatDate(c.published_at || c.created_at)}</span>
                </div>
                <h2 className="font-serif font-bold text-xl text-[#20232A]">{c.article_title}</h2>
                <p className="text-sm font-semibold text-[#7A1424]">{c.summary}</p>
                <p className="text-sm text-gray-700 leading-relaxed">{c.details}</p>
                {c.article_id && (
                  <Link
                    to={`/article/${c.article_id}`}
                    className="inline-block text-xs font-bold uppercase tracking-wider text-[#7A1424] hover:underline pt-1"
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
