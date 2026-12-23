import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import SmartImage from "../components/SmartImage";
import { PUBLICATION, EDITORIAL_BOARD_POSITIONS } from "../utils/editorial";
import { checkTableExists } from "../utils/cmsService";
import { applyPageSeo } from "../utils/seo";
import { Users, ShieldCheck, BookOpen } from "lucide-react";

export default function EditorialBoardPage() {
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState([]);

  useEffect(() => {
    applyPageSeo({
      title: "Editorial Board",
      description: `Verified Editorial Board and student journalists of ${PUBLICATION.name} at ${PUBLICATION.institution}.`,
    });

    async function load() {
      setLoading(true);
      try {
        const hasTable = await checkTableExists("editorial_board_members");
        if (hasTable) {
          const { data } = await supabase
            .from("editorial_board_members")
            .select("*")
            .eq("is_verified", true)
            .eq("is_active", true)
            .order("sort_order", { ascending: true })
            .order("full_name", { ascending: true });
          setMembers(data || []);
        }
      } catch (err) {
        console.error("Failed loading editorial board:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const departments = useMemo(() => {
    const groups = ["Executive Board", "Section Editors", "Editorial Staff", "Visual & Multimedia", "Advisory"];
    return groups.map((dept) => ({
      dept,
      members: members.filter((m) => (m.department || "Editorial Board") === dept),
    }));
  }, [members]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full space-y-12">
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 lg:p-10 text-center shadow-sm">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-2">
            Editorial Board &mdash; A.Y. 2026&ndash;2027 &bull; {PUBLICATION.institution}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-[#1A1A1A] dark:text-[#EAEAEA]">
            Editorial Board &amp; Staff Masthead
          </h1>
          <p className="font-sans text-sm sm:text-base text-[#55524C] dark:text-[#A3A3A3] max-w-2xl mx-auto mt-3 leading-relaxed">
            The verified student editors, writers, photojournalists, layout artists, and publication adviser upholding responsible campus journalism at {PUBLICATION.shortInstitution}.
          </p>
        </header>

        {loading ? (
          <div className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-12 text-center font-serif italic text-[#76726B] dark:text-[#A3A3A3]">
            Loading verified Editorial Board roster...
          </div>
        ) : members.length === 0 ? (
          <div className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-10 text-center space-y-4">
            <Users size={36} className="mx-auto text-[#7A1424]" />
            <h2 className="font-serif font-bold text-2xl text-[#1A1A1A] dark:text-[#EAEAEA]">
              Editorial Board Roster Pending Verification
            </h2>
            <p className="text-sm text-[#4A4742] dark:text-[#B5B5B5] max-w-xl mx-auto leading-relaxed">
              In accordance with our publication standards, only formally appointed and verified Editorial Board members are displayed here. Verified appointments can be published by the Editor-in-Chief or Publication Adviser in the Newsroom CMS.
            </p>
            <div className="pt-4 border-t border-[#E5E2DC] dark:border-[#2A2A2A] max-w-2xl mx-auto text-left">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-3 text-center">
                Official Newsroom Organizational Structure
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {EDITORIAL_BOARD_POSITIONS.map((pos) => (
                  <div key={pos.title} className="p-2.5 bg-[#FAF9F6] dark:bg-[#181818] border border-[#E5E2DC] dark:border-[#2A2A2A] font-semibold text-[#1A1A1A] dark:text-[#EAEAEA]">
                    {pos.title}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            {departments
              .filter((g) => g.members.length > 0)
              .map((group) => {
                const isDirectoryList = group.dept === "Editorial Staff";
                return (
                  <section key={group.dept} className="space-y-5">
                    <div className="flex items-center justify-between border-b border-[#7A1424] pb-2">
                      <h2 className="font-serif font-black tracking-tight text-2xl text-[#1A1A1A] dark:text-[#EAEAEA]">
                        {group.dept}
                      </h2>
                      <span className="font-mono text-xs text-[#76726B] dark:text-[#A3A3A3]">
                        {group.members.length} {group.members.length === 1 ? "Member" : "Members"}
                      </span>
                    </div>

                    {isDirectoryList ? (
                      <div className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A]">
                        {group.members.map((m) => (
                          <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <Link
                                to={`/author/${encodeURIComponent(m.full_name)}`}
                                className="font-serif font-bold text-base text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424] dark:hover:text-[#E06C75] truncate"
                              >
                                {m.full_name}
                              </Link>
                              <span className="font-mono text-[11px] uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                                {m.position}
                              </span>
                            </div>
                            <div className="flex items-center gap-4 font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3] shrink-0">
                              {m.assigned_section && <span>{m.assigned_section}</span>}
                              <Link
                                to={`/author/${encodeURIComponent(m.full_name)}`}
                                className="font-bold text-[#7A1424] dark:text-[#E06C75] hover:underline"
                              >
                                Portfolio &rarr;
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {group.members.map((m) => (
                          <div key={m.id} className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-5 flex flex-col justify-between gap-4">
                            <div className="flex items-start gap-4">
                              {m.photo_url ? (
                                <SmartImage
                                  src={m.photo_url}
                                  alt={m.full_name}
                                  mode="avatar"
                                  fit="cover"
                                  containerClassName="w-16 h-16 rounded-full border border-[#E5E2DC] dark:border-[#2A2A2A] shrink-0 overflow-hidden"
                                />
                              ) : (
                                <div className="w-16 h-16 rounded-full bg-[#7A1424] text-white flex items-center justify-center font-serif font-black text-xl shrink-0">
                                  {m.full_name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                                  {m.position}
                                </p>
                                <Link
                                  to={`/author/${encodeURIComponent(m.full_name)}`}
                                  className="font-serif font-bold tracking-tight text-lg text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424] dark:hover:text-[#E06C75] block truncate"
                                >
                                  {m.full_name}
                                </Link>
                                {m.assigned_section && (
                                  <p className="font-mono text-[11px] text-[#76726B] dark:text-[#A3A3A3]">Desk: {m.assigned_section}</p>
                                )}
                              </div>
                            </div>
                            {m.bio && <p className="text-xs text-[#4A4742] dark:text-[#B5B5B5] leading-relaxed">{m.bio}</p>}
                            <div className="pt-3 border-t border-[#E5E2DC] dark:border-[#2A2A2A] flex items-center justify-between font-mono text-[10px]">
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                                <ShieldCheck size={12} /> Verified
                              </span>
                              <Link
                                to={`/author/${encodeURIComponent(m.full_name)}`}
                                className="font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline"
                              >
                                View Portfolio &rarr;
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
          </div>
        )}

        <section className="bg-[#121212] text-[#EAEAEA] border border-[#2A2A2A] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <BookOpen size={22} className="text-[#E06C75] shrink-0 mt-1" />
            <div>
              <h2 className="font-serif font-bold text-lg text-white">Editorial Standards &amp; Charter</h2>
              <p className="text-xs text-[#B5B5B5] mt-1">
                Learn about our newsroom ethics, fact-checking policy, and student press independence.
              </p>
            </div>
          </div>
          <Link
            to="/about"
            className="px-5 py-2.5 bg-[#7A1424] text-white font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#A52A36] transition-colors shrink-0"
          >
            Read Publication Charter
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  );
}
