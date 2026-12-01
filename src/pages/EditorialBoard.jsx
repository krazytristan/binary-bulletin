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
    <div className="min-h-screen bg-[#F5F3EF] text-[#20232A] font-sans flex flex-col">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex-1 w-full space-y-12">
        <header className="text-center border-b-4 border-[#20232A] pb-8">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7A1424] mb-2">
            {PUBLICATION.institution}
          </p>
          <h1 className="font-serif font-black text-4xl sm:text-5xl uppercase tracking-tight text-[#20232A]">
            Editorial Board &amp; Staff
          </h1>
          <p className="font-serif text-base text-gray-600 max-w-2xl mx-auto mt-3">
            The verified student editors, writers, photojournalists, layout artists, and publication adviser upholding responsible campus journalism at {PUBLICATION.shortInstitution}.
          </p>
        </header>

        {loading ? (
          <div className="bg-white border-2 border-[#20232A] p-12 text-center font-serif italic text-gray-500">
            Loading verified Editorial Board roster...
          </div>
        ) : members.length === 0 ? (
          <div className="bg-white border-2 border-[#20232A] p-10 text-center space-y-4">
            <Users size={36} className="mx-auto text-[#7A1424]" />
            <h2 className="font-serif font-bold text-2xl text-[#20232A]">
              Editorial Board Roster Pending Verification
            </h2>
            <p className="text-sm text-gray-600 max-w-xl mx-auto leading-relaxed">
              In accordance with our publication standards, only formally appointed and verified Editorial Board members are displayed here. Verified appointments can be published by the Editor-in-Chief or Publication Adviser in the Newsroom CMS.
            </p>
            <div className="pt-4 border-t border-gray-200 max-w-2xl mx-auto text-left">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#7A1424] mb-3 text-center">
                Official Newsroom Organizational Structure
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {EDITORIAL_BOARD_POSITIONS.map((pos) => (
                  <div key={pos.title} className="p-2.5 bg-[#F5F3EF] border border-gray-200 font-semibold text-[#20232A]">
                    {pos.title}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-10">
            {departments
              .filter((g) => g.members.length > 0)
              .map((group) => (
                <section key={group.dept} className="space-y-4">
                  <h2 className="font-serif font-black text-2xl uppercase text-[#20232A] border-b-2 border-[#7A1424] pb-2">
                    {group.dept}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {group.members.map((m) => (
                      <div key={m.id} className="bg-white border-2 border-[#20232A] p-5 flex flex-col justify-between gap-4">
                        <div className="flex items-start gap-4">
                          {m.photo_url ? (
                            <SmartImage
                              src={m.photo_url}
                              alt={m.full_name}
                              mode="avatar"
                              fit="cover"
                              containerClassName="w-16 h-16 border-2 border-[#20232A] shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 bg-[#7A1424] text-white flex items-center justify-center font-serif font-black text-xl shrink-0">
                              {m.full_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-[#7A1424]">
                              {m.position}
                            </p>
                            <Link
                              to={`/author/${encodeURIComponent(m.full_name)}`}
                              className="font-serif font-black text-lg text-[#20232A] hover:text-[#7A1424] block truncate"
                            >
                              {m.full_name}
                            </Link>
                            {m.assigned_section && (
                              <p className="text-xs text-gray-500">Section: {m.assigned_section}</p>
                            )}
                          </div>
                        </div>
                        {m.bio && <p className="text-xs text-gray-600 leading-relaxed">{m.bio}</p>}
                        <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1 text-emerald-800 font-bold">
                            <ShieldCheck size={13} /> Verified Appointment
                          </span>
                          <Link
                            to={`/author/${encodeURIComponent(m.full_name)}`}
                            className="font-bold uppercase tracking-wider text-[#7A1424] hover:underline"
                          >
                            View Portfolio &rarr;
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
          </div>
        )}

        <section className="bg-[#20232A] text-white p-6 sm:p-8 border-2 border-[#20232A] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <BookOpen size={24} className="text-[#A52A36] shrink-0 mt-1" />
            <div>
              <h2 className="font-serif font-bold text-lg">Editorial Standards &amp; Charter</h2>
              <p className="text-xs text-gray-300 mt-1">
                Learn about our newsroom ethics, fact-checking policy, and student press independence.
              </p>
            </div>
          </div>
          <Link
            to="/about"
            className="px-5 py-2.5 bg-[#7A1424] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] shrink-0"
          >
            Read Publication Charter
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  );
}
