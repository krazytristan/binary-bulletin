import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { PUBLICATION } from "../utils/editorial";
import { Shield, Mail, MapPin, Lock, CheckCircle2 } from "lucide-react";

const SUBMISSION_TYPES = [
  "Anonymous News Tip",
  "Letter to the Editor",
  "Correction Request",
  "Join the Staff",
];

export default function Contact() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [submissionType, setSubmissionType] = useState("Letter to the Editor");
  const [anonymous, setAnonymous] = useState(false);

  useEffect(() => {
    document.title = `Letters to the Editor | ${PUBLICATION.name}`;
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.target);
    const { name, email, message } = Object.fromEntries(formData);

    try {
      const { error: supabaseError } = await supabase
        .from("messages")
        .insert([{ name: name.trim(), email: email.trim(), message: message.trim(), created_at: new Date().toISOString() }]);

      if (supabaseError) throw supabaseError;
      setSubmitted(true);
    } catch (err) {
      setError("Submission failed. Please verify your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#EAEAEA] font-sans antialiased selection:bg-[#7A1424] selection:text-white flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full">
        <header className="relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md p-6 sm:p-8 mb-10 sm:mb-12 shadow-sm">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-2">
            Editorial Board &amp; Correspondence
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-[#1A1A1A] dark:text-[#EAEAEA] mb-3">
            Submit a Tip &amp; Contact the Newsroom
          </h1>
          <p className="font-sans text-[#55524C] dark:text-[#A3A3A3] text-sm sm:text-base max-w-2xl leading-relaxed">
            Submit campus news tips, event coverage requests, corrections, or letters of opinion directly to the editorial staff of {PUBLICATION.name}.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* LEFT COLUMN (~40%): NEWSROOM DESK & SOURCE PROTECTION */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md border border-[#E5E2DC] dark:border-[#2A2A2A] divide-y divide-[#E5E2DC] dark:divide-[#2A2A2A] overflow-hidden shadow-sm">
              <div className="p-5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75]">
                  Newsroom Contact Directory
                </p>
              </div>
              <div className="p-5 flex items-start gap-3">
                <Mail size={16} className="text-[#7A1424] dark:text-[#E06C75] mt-0.5 shrink-0" />
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                    Editorial &amp; Partnerships
                  </p>
                  <a
                    href={`mailto:${PUBLICATION.email}`}
                    className="text-sm font-semibold text-[#1A1A1A] dark:text-[#EAEAEA] hover:text-[#7A1424] dark:hover:text-[#E06C75]"
                  >
                    {PUBLICATION.email}
                  </a>
                </div>
              </div>
              <div className="p-5 flex items-start gap-3">
                <MapPin size={16} className="text-[#7A1424] dark:text-[#E06C75] mt-0.5 shrink-0" />
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                    Newsroom Office
                  </p>
                  <p className="text-sm font-medium text-[#1A1A1A] dark:text-[#EAEAEA]">
                    {PUBLICATION.institution}
                  </p>
                  <p className="text-xs text-[#76726B] dark:text-[#A3A3A3] mt-0.5">
                    {PUBLICATION.location}
                  </p>
                </div>
              </div>
              <div className="p-5">
                <Link
                  to="/corrections"
                  className="font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:underline"
                >
                  View Public Corrections Log &rarr;
                </Link>
              </div>
            </div>

            <div className="bg-[#121212] text-[#EAEAEA] border border-[#2A2A2A] p-6 space-y-3">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#E06C75]">
                <Lock size={14} /> Anonymous Tip &amp; Source Protection
              </div>
              <p className="text-xs text-[#B5B5B5] leading-relaxed">
                Student and faculty tips are reviewed confidentially by the Editor-in-Chief and Managing Editor. Toggle <strong className="text-white">Submit Anonymously</strong> on the form to withhold your name and email while sharing verified campus leads.
              </p>
            </div>
          </aside>

          {/* RIGHT COLUMN (~60%): INTERACTIVE SUBMISSION FORM */}
          <div className="lg:col-span-7">
            {submitted ? (
              <div className="text-center py-14 bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-8 space-y-4">
                <CheckCircle2 size={36} className="mx-auto text-emerald-600" />
                <h2 className="text-2xl sm:text-3xl font-serif font-black tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
                  Correspondence Received
                </h2>
                <p className="font-sans text-sm text-[#4A4742] dark:text-[#B5B5B5] max-w-md mx-auto leading-relaxed">
                  Thank you for writing to {PUBLICATION.name}. Your <span className="font-semibold">{submissionType}</span> has been logged for review by our editorial desk.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="min-h-[44px] px-5 py-2.5 border border-[#7A1424] font-mono text-xs font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] hover:bg-[#7A1424] hover:text-white transition-colors"
                >
                  Submit Another Message
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-white dark:bg-[#1E1E1E] border border-[#E5E2DC] dark:border-[#2A2A2A] p-6 sm:p-8 space-y-6"
              >
                {/* SUBMISSION TYPE PILLS */}
                <div>
                  <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3] mb-2.5">
                    Submission Category
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SUBMISSION_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          setSubmissionType(type);
                          if (type === "Anonymous News Tip") setAnonymous(true);
                        }}
                        className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                          submissionType === type
                            ? "bg-[#7A1424] text-white border-[#7A1424] font-bold"
                            : "bg-transparent text-[#4A4742] dark:text-[#B5B5B5] border-neutral-300 dark:border-neutral-700 hover:border-[#7A1424]"
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ANONYMITY TOGGLE */}
                <label className="flex items-center justify-between gap-3 p-3.5 bg-[#FAF9F6] dark:bg-[#181818] border border-[#E5E2DC] dark:border-[#2A2A2A] cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <Shield size={15} className="text-[#7A1424] dark:text-[#E06C75]" />
                    <span className="text-xs font-semibold text-[#1A1A1A] dark:text-[#EAEAEA]">
                      Submit Anonymously (hide my name &amp; email)
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={anonymous}
                    onChange={(e) => setAnonymous(e.target.checked)}
                    className="accent-[#7A1424] w-4 h-4"
                  />
                </label>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-2"
                    >
                      Full Name
                    </label>
                    <input
                      id="contact-name"
                      required
                      name="name"
                      type="text"
                      readOnly={anonymous}
                      value={anonymous ? "Anonymous Source" : undefined}
                      placeholder="Juan Dela Cruz"
                      className="w-full bg-transparent border border-neutral-300 dark:border-neutral-700 px-3.5 py-2.5 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] focus:border-[#7A1424] focus:ring-1 focus:ring-[#7A1424] outline-none transition-colors"
                      disabled={loading}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-2"
                    >
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      required
                      name="email"
                      type="email"
                      readOnly={anonymous}
                      value={anonymous ? "anonymous@binarybulletin.local" : undefined}
                      placeholder="student@ama.edu.ph"
                      className="w-full bg-transparent border border-neutral-300 dark:border-neutral-700 px-3.5 py-2.5 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] focus:border-[#7A1424] focus:ring-1 focus:ring-[#7A1424] outline-none transition-colors"
                      disabled={loading}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1424] dark:text-[#E06C75] mb-2"
                  >
                    {submissionType} Details
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    name="message"
                    rows="6"
                    placeholder="Write your letter, news tip, or editorial inquiry here..."
                    className="w-full bg-transparent border border-neutral-300 dark:border-neutral-700 p-4 text-sm text-[#1A1A1A] dark:text-[#EAEAEA] focus:border-[#7A1424] focus:ring-1 focus:ring-[#7A1424] outline-none transition-colors resize-y"
                    disabled={loading}
                  ></textarea>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#E5E2DC] dark:border-[#2A2A2A]">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-[#A3A3A3]">
                    {PUBLICATION.shortInstitution} &bull; Editorial Review
                  </span>
                  <button
                    type="submit"
                    disabled={loading}
                    className="bg-[#7A1424] text-white px-7 py-3 font-mono font-bold text-xs uppercase tracking-wider hover:bg-[#A52A36] transition-colors disabled:opacity-50"
                  >
                    {loading ? "Submitting..." : `Send ${submissionType}`}
                  </button>
                </div>
                {error && (
                  <p className="text-xs font-bold text-red-700 dark:text-red-400 text-center mt-2">{error}</p>
                )}
              </form>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
