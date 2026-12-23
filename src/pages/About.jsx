import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import PublicationEmblem3D from "../components/PublicationEmblem3D";
import { Link } from "react-router-dom";
import { ShieldCheck, BookOpen, Users, CheckSquare } from "lucide-react";
import { PUBLICATION } from "../utils/editorial";
import { checkTableExists } from "../utils/cmsService";

export default function About() {
  const [loading, setLoading] = useState(true);
  const [missionOverride, setMissionOverride] = useState("");
  const [boardMembers, setBoardMembers] = useState([]);
  const [counts, setCounts] = useState({
    articles: 0,
    announcements: 0,
    events: 0,
    albums: 0,
  });

  useEffect(() => {
    document.title = `Masthead & Charter | ${PUBLICATION.name}`;
    fetchLiveStats();
  }, []);

  const fetchLiveStats = async () => {
    setLoading(true);
    try {
      const [art, ann, evt, gal, hasSettings] = await Promise.all([
        supabase.from("articles").select("id", { count: "exact", head: true }),
        supabase.from("announcements").select("id", { count: "exact", head: true }),
        supabase.from("events").select("id", { count: "exact", head: true }),
        supabase.from("gallery").select("id", { count: "exact", head: true }),
        checkTableExists("site_settings"),
      ]);

      if (hasSettings) {
        const { data: cfg } = await supabase
          .from("site_settings")
          .select("homepage_config")
          .eq("id", "default")
          .maybeSingle();
        if (cfg?.homepage_config?.aboutMission) {
          setMissionOverride(cfg.homepage_config.aboutMission);
        }
        if (Array.isArray(cfg?.homepage_config?.editorialBoard)) {
          setBoardMembers(cfg.homepage_config.editorialBoard);
        }
      }

      setCounts({
        articles: art.count || 0,
        announcements: ann.count || 0,
        events: evt.count || 0,
        albums: gal.count || 0,
      });
    } catch (err) {
      console.error("Failed to retrieve publication records:", err);
    } finally {
      setLoading(false);
    }
  };

  const standards = [
    {
      icon: <ShieldCheck size={20} className="text-[#7A1424]" />,
      title: "Accuracy & Verification",
      description:
        "Every campus news report, advisory, and event schedule is checked against official school memoranda and verified sources prior to publication.",
    },
    {
      icon: <BookOpen size={20} className="text-[#7A1424]" />,
      title: "Editorial Independence",
      description:
        "News coverage remains factual and objective, while editorials and opinion columns clearly distinguish commentary from straight news reporting.",
    },
    {
      icon: <Users size={20} className="text-[#7A1424]" />,
      title: "Student-Centered Voice",
      description:
        "We serve the students, faculty, and staff of AMA Computer College Lipa Campus by amplifying campus issues, achievements, and creative works.",
    },
    {
      icon: <CheckSquare size={20} className="text-[#7A1424]" />,
      title: "Accountability & Corrections",
      description:
        "Readers may submit feedback, clarifications, or correction requests directly through our Letters to the Editor desk for prompt editorial review.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1424] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full">
        {/* EDITORIAL STATEMENT HERO */}
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 lg:p-10 mb-12 shadow-sm">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-3">
            About The Publication &bull; {PUBLICATION.institution}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-[#1A1A1A] dark:text-[#EAEAEA] max-w-4xl">
            Independent, student-led campus journalism committed to accuracy and public accountability.
          </h1>
        </header>

        {loading ? (
          <div className="text-center font-serif italic text-[#76726B] dark:text-[#A3A3A3] py-12">
            Retrieving publication records...
          </div>
        ) : (
          <div className="space-y-16">
            {/* 2-COLUMN ASYMMETRIC SPLIT: MISSION & FOUNDING STORY + KEY FACTS SIDEBAR */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-7 space-y-8 max-w-[65ch]">
                <div>
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-3">
                    Editorial Mission
                  </h2>
                  <blockquote className="text-lg sm:text-xl font-serif text-[#1A1A1A] dark:text-[#EAEAEA] leading-relaxed italic border-l-4 border-[#7A1424] pl-5 py-1">
                    &ldquo;
                    {missionOverride ||
                      "To empower the AMA Computer College Lipa Campus community through accurate, timely, and responsible journalism. We are committed to upholding editorial integrity and providing a credible digital platform where student voices resonate with clarity and purpose."}
                    &rdquo;
                  </blockquote>
                </div>

                <div className="space-y-6 pt-6 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                    Founding Story &amp; Institutional Record
                  </h2>
                  <div className="border-l-2 border-[#7A1424]/50 pl-5 space-y-6">
                    <div>
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] mb-1">
                        January 2025
                      </div>
                      <h3 className="text-xl font-serif font-bold tracking-tight mb-1.5 text-[#1A1A1A] dark:text-[#EAEAEA]">
                        Founding of The Binary Bulletin
                      </h3>
                      <p className="text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">
                        The Binary Bulletin was established as the official student publication of {PUBLICATION.institution}, forming a student-led newsroom dedicated to credible campus reporting and academic integrity.
                      </p>
                    </div>
                    <div>
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] mb-1">
                        January 2026
                      </div>
                      <h3 className="text-xl font-serif font-bold tracking-tight mb-1.5 text-[#1A1A1A] dark:text-[#EAEAEA]">
                        Digital Newsroom Launch
                      </h3>
                      <p className="text-sm sm:text-base text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">
                        The publication transitioned to a unified digital newsroom and archive platform, enabling timely campus bulletins, multimedia reporting, and direct engagement with students across the campus community.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* KEY FACTS & ARCHIVE INDEX SIDEBAR */}
              <aside className="lg:col-span-5 space-y-6">
                <PublicationEmblem3D />
                <div className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
                <div className="p-5">
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                    Publication Key Facts
                  </p>
                </div>
                <div className="p-5 flex items-baseline justify-between gap-4">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Founding Year</span>
                  <span className="font-serif font-bold text-base text-[#1A1A1A] dark:text-[#EAEAEA]">January 2025</span>
                </div>
                <div className="p-5 flex items-baseline justify-between gap-4">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Campus</span>
                  <span className="font-serif font-bold text-base text-[#1A1A1A] dark:text-[#EAEAEA] text-right">{PUBLICATION.location}</span>
                </div>
                <div className="p-5 flex items-baseline justify-between gap-4">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Frequency</span>
                  <span className="font-serif font-bold text-base text-[#1A1A1A] dark:text-[#EAEAEA] text-right">Continuous Digital &amp; Print</span>
                </div>
                <div className="p-5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] mb-3">
                    Live Published Archive Index
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="font-mono text-2xl font-bold text-[#7A1424] dark:text-[#E06C75] tabular-nums">{counts.articles}</div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Articles</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-bold text-[#7A1424] dark:text-[#E06C75] tabular-nums">{counts.announcements}</div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Bulletins</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-bold text-[#7A1424] dark:text-[#E06C75] tabular-nums">{counts.events}</div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Events</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-bold text-[#7A1424] dark:text-[#E06C75] tabular-nums">{counts.albums}</div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">Exhibits</div>
                    </div>
                  </div>
                </div>
                </div>
              </aside>
            </section>

            {boardMembers.length > 0 && (
              <section className="pt-8 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-6 flex items-center gap-2">
                  <Users size={15} /> Editorial Board
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {boardMembers.map((member, idx) => (
                    <div
                      key={idx}
                      className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-4"
                    >
                      <p className="font-serif font-bold text-[#1A1A1A] dark:text-[#EAEAEA] text-base">
                        {member.name}
                      </p>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mt-1">
                        {member.position}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* EDITORIAL STANDARDS & ETHICS GRID */}
            <section className="border-y border-[#E5E2DC] dark:border-[#2A2A2A] py-10">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-8">
                Journalistic &amp; Editorial Standards
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 lg:divide-x divide-[#E5E2DC] dark:divide-[#2A2A2A] gap-8 lg:gap-0">
                {standards.map((item, idx) => (
                  <div
                    key={item.title}
                    className={`${idx > 0 ? "lg:pl-6" : ""} ${idx < standards.length - 1 ? "lg:pr-6" : ""} space-y-2.5`}
                  >
                    <div className="flex items-center gap-2">
                      {item.icon}
                      <h3 className="font-serif font-bold tracking-tight text-lg text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* JOIN THE NEWSROOM BANNER */}
            <section className="bg-[#121212] text-[#EAEAEA] border border-[#2A2A2A] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#E06C75]">
                  Student Opportunities
                </p>
                <h2 className="font-serif font-black tracking-tight text-2xl sm:text-3xl text-white">
                  Join The Binary Bulletin Newsroom
                </h2>
                <p className="text-sm text-[#B5B5B5] leading-relaxed">
                  Open tracks for <strong className="text-white">Student Writers</strong>, <strong className="text-white">Photojournalists</strong>, <strong className="text-white">Graphic Artists</strong>, and <strong className="text-white">Web Developers</strong> at {PUBLICATION.shortInstitution}.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link
                  to="/contact"
                  className="inline-block bg-[#7A1424] text-white px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#A52A36] transition-colors"
                >
                  Apply / Contact Desk &rarr;
                </Link>
              </div>
            </section>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
