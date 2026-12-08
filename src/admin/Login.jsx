import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  Loader2,
  ShieldAlert,
  ArrowLeft,
  Quote,
  CheckCircle2,
  KeyRound,
  AlertTriangle,
  Newspaper,
} from "lucide-react";
import { PUBLICATION } from "../utils/editorial";

const PRESS_QUOTES = [
  {
    text: "Verify names, dates, quotations, and institutional claims before publication.",
    label: "Accuracy & Verification",
  },
  {
    text: "News reports remain factual and objective, while opinion and editorial pieces retain distinct perspectives.",
    label: "Editorial Independence",
  },
  {
    text: "Represent the voice, achievements, and stories of AMA Computer College Lipa Campus with integrity.",
    label: "Student-Centered Journalism",
  },
];

const REMEMBERED_EMAIL_KEY = "bb_admin_remembered_email";

export default function Login() {
  const navigate = useNavigate();

  const [mode, setMode] = useState("login"); // login | reset
  const [email, setEmail] = useState(() => localStorage.getItem(REMEMBERED_EMAIL_KEY) || "");
  const [rememberEmail, setRememberEmail] = useState(() =>
    Boolean(localStorage.getItem(REMEMBERED_EMAIL_KEY))
  );
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState(0);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        navigate("/admin-panel/dashboard", { replace: true });
      }
    });
    return () => subscription?.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    const timer = setInterval(() => {
      setQuoteIdx((prev) => (prev + 1) % PRESS_QUOTES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const handleKeyCheck = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    const normalizedEmail = email.trim().toLowerCase();
    if (rememberEmail) {
      localStorage.setItem(REMEMBERED_EMAIL_KEY, normalizedEmail);
    } else {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) throw error;
    } catch (err) {
      setErrorMsg(
        err?.message && !/invalid login/i.test(err.message)
          ? err.message
          : "Authentication failed. Please check your email and password and try again."
      );
      setLoading(false);
    }
  };

  const handleResetRequest = async (e) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMsg("Please enter your staff email address.");
      return;
    }
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/admin`,
      });
      if (error) throw error;
      setSuccessMsg(
        `A password reset link has been sent to ${normalizedEmail}. Please check your inbox.`
      );
    } catch (err) {
      setErrorMsg(err?.message || "Unable to send password reset email.");
    } finally {
      setLoading(false);
    }
  };

  const todayStr = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const activeQuote = PRESS_QUOTES[quoteIdx];

  return (
    <div className="min-h-screen flex bg-[#F5F3EF] font-sans text-[#20232A] selection:bg-[#7A1324] selection:text-white">
      {/* LEFT PANE: PRESS ROOM BRANDING & INTERACTIVE PRINCIPLES */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-[#7A1324] flex-col justify-between overflow-hidden border-r-4 border-[#20232A]">
        <div className="absolute inset-0">
          <img
            src="/ama-bg.jpg"
            alt="AMA Computer College Lipa Campus"
            className="w-full h-full object-cover opacity-30 grayscale transition-transform duration-1000 hover:scale-105"
            onError={(e) => {
              e.target.style.display = "none";
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#20232A] via-[#7A1324]/70 to-[#7A1324]/90" />
        </div>

        <div className="relative z-10 p-12 h-full flex flex-col justify-between">
          <div className="flex items-center justify-between gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-white/85 hover:text-white transition-colors text-xs uppercase tracking-widest font-bold"
            >
              <ArrowLeft size={16} /> Return to Publication
            </Link>
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/70">
              {todayStr}
            </span>
          </div>

          <div className="max-w-lg space-y-6">
            <div className="flex items-center gap-3">
              <img
                src="/binary-logo.png"
                alt="The Binary Bulletin"
                className="h-12 w-12 object-contain bg-white rounded-full p-1 border-2 border-white/40"
              />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/80">
                  {PUBLICATION.institution}
                </p>
                <p className="font-serif font-black text-xl text-white uppercase tracking-tight">
                  {PUBLICATION.name}
                </p>
              </div>
            </div>

            <h2 className="text-4xl xl:text-5xl font-serif font-black text-white leading-tight">
              The Digital Press Room
            </h2>

            {/* INTERACTIVE ROTATING EDITORIAL PRINCIPLE */}
            <div className="bg-[#20232A]/75 backdrop-blur-sm border border-white/15 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#A52A36] bg-white px-2 py-0.5">
                  {activeQuote.label}
                </span>
                <Quote size={18} className="text-white/40" />
              </div>
              <AnimatePresence mode="wait">
                <motion.p
                  key={quoteIdx}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                  className="text-base text-white/90 font-serif leading-relaxed italic"
                >
                  &ldquo;{activeQuote.text}&rdquo;
                </motion.p>
              </AnimatePresence>
              <div className="flex items-center gap-2 pt-1">
                {PRESS_QUOTES.map((q, idx) => (
                  <button
                    key={q.label}
                    type="button"
                    aria-label={`Show principle: ${q.label}`}
                    onClick={() => setQuoteIdx(idx)}
                    className={`h-1.5 transition-all ${
                      idx === quoteIdx ? "w-6 bg-white" : "w-2 bg-white/35 hover:bg-white/60"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/20 pt-5">
              <span className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
                Newsroom CMS &amp; Editorial Desk
              </span>
              <span className="flex items-center gap-2 text-[10px] font-bold text-emerald-400 uppercase tracking-widest">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                System Online
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT PANE: INTERACTIVE LOGIN / RESET CARD */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-10 lg:p-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 sm:p-8 shadow-[6px_6px_0px_0px_rgba(122,20,36,1)]"
        >
          {/* MOBILE / TABLET BRAND HEADER */}
          <div className="lg:hidden flex items-center gap-3 pb-5 mb-5 border-b border-gray-200">
            <img
              src="/binary-logo.png"
              alt="The Binary Bulletin"
              className="h-10 w-10 object-contain rounded-full border border-[#20232A] p-0.5"
            />
            <div>
              <p className="font-serif font-black text-base uppercase text-[#20232A] leading-none">
                {PUBLICATION.name}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#7A1324] mt-1">
                Press Room CMS
              </p>
            </div>
          </div>

          <div className="mb-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A1324] mb-1 flex items-center gap-1.5">
              <Newspaper size={12} /> Authorized Staff Access
            </p>
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-[#20232A] tracking-tight">
              {mode === "login" ? "Editor Sign In" : "Reset Password"}
            </h1>
            <p className="text-gray-500 text-xs mt-1">
              {mode === "login"
                ? "Sign in with your newsroom credentials to manage articles, reviews, and media."
                : "Enter your registered staff email to receive a secure password reset link."}
            </p>
          </div>

          {/* MODE SWITCHER TABS */}
          <div className="grid grid-cols-2 border-2 border-[#20232A] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setErrorMsg("");
                setSuccessMsg("");
              }}
              className={`py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                mode === "login"
                  ? "bg-[#7A1324] text-white"
                  : "bg-[#F5F3EF] text-[#20232A] hover:bg-gray-200"
              }`}
            >
              Staff Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("reset");
                setErrorMsg("");
                setSuccessMsg("");
              }}
              className={`py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                mode === "reset"
                  ? "bg-[#7A1324] text-white"
                  : "bg-[#F5F3EF] text-[#20232A] hover:bg-gray-200"
              }`}
            >
              Forgot Password
            </button>
          </div>

          <AnimatePresence mode="wait">
            {errorMsg && (
              <motion.div
                key="err"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="bg-red-50 border-2 border-[#A52A36] text-[#7A1324] p-3.5 mb-5 text-xs flex items-start gap-2.5"
              >
                <ShieldAlert size={18} className="shrink-0 mt-0.5" />
                <span className="font-medium leading-relaxed">{errorMsg}</span>
              </motion.div>
            )}

            {successMsg && (
              <motion.div
                key="ok"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="bg-emerald-50 border-2 border-emerald-700 text-emerald-900 p-3.5 mb-5 text-xs flex items-start gap-2.5"
              >
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                <span className="font-medium leading-relaxed">{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {mode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#20232A] uppercase tracking-widest block">
                  Email Address
                </label>
                <div className="relative group">
                  <Mail
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7A1324] transition-colors"
                    size={17}
                  />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@ama.edu.ph"
                    className="w-full bg-white border-2 border-gray-300 py-3 pl-10 pr-4 focus:border-[#7A1324] outline-none transition-all text-sm text-[#20232A]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[11px] font-bold text-[#20232A] uppercase tracking-widest">
                    Password
                  </label>
                  {capsLockOn && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-amber-700">
                      <AlertTriangle size={11} /> Caps Lock On
                    </span>
                  )}
                </div>
                <div className="relative group">
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7A1324] transition-colors"
                    size={17}
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={handleKeyCheck}
                    onKeyDown={handleKeyCheck}
                    placeholder="••••••••••••"
                    className="w-full bg-white border-2 border-gray-300 py-3 pl-10 pr-11 focus:border-[#7A1324] outline-none transition-all text-sm text-[#20232A]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#7A1324] transition-colors p-1"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-gray-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                    className="accent-[#7A1324]"
                  />
                  Remember my email
                </label>
                <button
                  type="button"
                  onClick={() => setMode("reset")}
                  className="text-xs font-bold text-[#7A1324] hover:underline"
                >
                  Need help signing in?
                </button>
              </div>

              <button
                disabled={loading}
                type="submit"
                className="w-full py-3.5 mt-2 font-bold uppercase tracking-widest text-xs text-white bg-[#7A1324] hover:bg-[#A52A36] disabled:opacity-50 transition-colors flex items-center justify-center gap-2.5"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <span>Access Newsroom Dashboard</span>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetRequest} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[#20232A] uppercase tracking-widest block">
                  Registered Staff Email
                </label>
                <div className="relative group">
                  <Mail
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#7A1324] transition-colors"
                    size={17}
                  />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@ama.edu.ph"
                    className="w-full bg-white border-2 border-gray-300 py-3 pl-10 pr-4 focus:border-[#7A1324] outline-none transition-all text-sm text-[#20232A]"
                  />
                </div>
              </div>

              <button
                disabled={loading}
                type="submit"
                className="w-full py-3.5 font-bold uppercase tracking-widest text-xs text-white bg-[#20232A] hover:bg-[#7A1324] disabled:opacity-50 transition-colors flex items-center justify-center gap-2.5"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Sending Reset Link...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={16} />
                    <span>Send Password Reset Email</span>
                  </>
                )}
              </button>
            </form>
          )}

          <div className="mt-7 pt-5 border-t border-gray-200 flex items-center justify-between text-xs">
            <Link
              to="/"
              className="font-bold uppercase tracking-widest text-gray-500 hover:text-[#7A1324] transition-colors"
            >
              &larr; Front Page
            </Link>
            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
              {PUBLICATION.shortInstitution}
            </span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
