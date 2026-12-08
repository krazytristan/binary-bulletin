import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { hasPermission, ROLE_DESCRIPTIONS } from "../../utils/rbac";
import { formatDate } from "../../utils/editorial";
import {
  checkTableExists,
  logActivity,
} from "../../utils/cmsService";
import SmartImage from "../../components/SmartImage";
import { ACCEPTED_IMAGE_INPUT, validateImageFile } from "../../utils/imageUtils";
import {
  User,
  Settings as SettingsIcon,
  Save,
  Upload,
  KeyRound,
  Download,
  AlertTriangle,
  CheckCircle2,
  Shield,
} from "lucide-react";

export default function Settings() {
  const {
    user,
    profile,
    role = "Staff Writer",
    refreshProfile,
  } = useOutletContext() || {};
  const canManageSettings = hasPermission(role, "manageSettings");

  const [tab, setTab] = useState("profile");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [siteTableReady, setSiteTableReady] = useState(false);
  const [toast, setToast] = useState(null);

  const [profileForm, setProfileForm] = useState({
    full_name: "",
    avatar_url: "",
    bio: "",
  });
  const [passwordForm, setPasswordForm] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [systemForm, setSystemForm] = useState({
    publication_name: "The Binary Bulletin",
    publication_tagline:
      "Official Student Publication of AMA Computer College Lipa Campus",
    publication_description: "",
    institution_name: "AMA Computer College Lipa Campus",
    logo_url: "/binary-logo.png",
    favicon_url: "/binary-logo.png",
    primary_color: "#7A1324",
    accent_color: "#A52A36",
    secondary_color: "#20232A",
    seo_title: "",
    seo_description: "",
    facebook_url: "",
    twitter_url: "",
    instagram_url: "",
    youtube_url: "",
    default_article_status: "draft",
    comment_moderation: "pre_moderate",
    allow_public_registration: false,
    timezone: "Asia/Manila",
    maintenance_mode: false,
    maintenance_message: "",
    privacy_policy: "",
    terms_of_use: "",
  });

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    if (profile) {
      setProfileForm({
        full_name: profile.full_name || "",
        avatar_url: profile.avatar_url || "",
        bio: profile.bio || "",
      });
    }
  }, [profile]);

  const loadSystemSettings = useCallback(async () => {
    const exists = await checkTableExists("site_settings");
    setSiteTableReady(exists);
    if (!exists) return;

    const { data } = await supabase
      .from("site_settings")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    if (data) {
      setSystemForm((prev) => ({
        ...prev,
        ...data,
      }));
    }
  }, []);

  useEffect(() => {
    loadSystemSettings();
  }, [loadSystemSettings]);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    setUploadingAvatar(true);
    try {
      const check = await validateImageFile(file);
      if (!check.valid) throw new Error(check.error);

      const ext = file.name.split(".").pop() || "jpg";
      const fileName = `avatar_${user.id}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(fileName, file, { contentType: file.type, cacheControl: "3600" });
      if (upErr) throw upErr;

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(fileName);

      setProfileForm((p) => ({ ...p, avatar_url: publicUrl }));
      showToast("success", "Avatar uploaded. Save profile to apply.");
    } catch (err) {
      showToast("error", err.message || "Avatar upload failed.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    setSaving(true);
    try {
      const base = {
        full_name: profileForm.full_name.trim(),
        avatar_url: profileForm.avatar_url.trim() || null,
      };
      const ext = {
        ...base,
        bio: profileForm.bio.trim() || null,
      };

      let { data, error } = await supabase
        .from("profiles")
        .update(ext)
        .eq("id", user.id)
        .select();

      if (error && /column .* does not exist/i.test(error.message || "")) {
        const retry = await supabase
          .from("profiles")
          .update(base)
          .eq("id", user.id)
          .select();
        data = retry.data;
        error = retry.error;
      }

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("Profile update did not affect any rows. Check RLS policies.");
      }

      await refreshProfile?.();
      await logActivity({
        action: "Updated personal editorial profile",
        userId: user.id,
        userName: profileForm.full_name,
        userRole: role,
        entityType: "profile",
      });
      showToast("success", "Profile updated.");
    } catch (err) {
      showToast("error", err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/admin`,
      });
      if (error) throw error;
      showToast("success", `Password reset link sent to ${user.email}.`);
    } catch (err) {
      showToast("error", err.message || "Reset request failed.");
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword.length < 8) {
      showToast("error", "New password must be at least 8 characters.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showToast("error", "Passwords do not match.");
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: passwordForm.newPassword,
      });
      if (error) throw error;
      setPasswordForm({ newPassword: "", confirmPassword: "" });
      await logActivity({
        action: "Updated account password",
        userId: user?.id,
        userName: profileForm.full_name || profile?.full_name,
        userRole: role,
        entityType: "auth",
      });
      showToast("success", "Password updated successfully.");
    } catch (err) {
      showToast("error", err.message || "Failed to update password.");
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSaveSystem = async (e) => {
    e.preventDefault();
    if (!canManageSettings || !siteTableReady) return;
    setSaving(true);
    try {
      const payload = {
        ...systemForm,
        id: "default",
        updated_by: user?.id || null,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from("site_settings")
        .upsert(payload, { onConflict: "id" })
        .select();
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("Settings update was blocked by database permissions.");
      }

      setSystemForm((prev) => ({ ...prev, ...data[0] }));
      await loadSystemSettings();

      await logActivity({
        action: "Updated publication & system settings",
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
        entityType: "site_settings",
      });
      showToast("success", "Publication & system settings saved.");
    } catch (err) {
      showToast("error", err.message || "Failed saving system settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    if (!canManageSettings) return;
    setExportingBackup(true);
    try {
      const [articles, announcements, events, gallery, videos, categories, profiles] =
        await Promise.all([
          supabase.from("articles").select("*"),
          supabase.from("announcements").select("*"),
          supabase.from("events").select("*"),
          supabase.from("gallery").select("*"),
          supabase.from("videos").select("*"),
          supabase.from("categories").select("*"),
          supabase.from("profiles").select("*"),
        ]);

      const snapshot = {
        exportedAt: new Date().toISOString(),
        exportedBy: profile?.email || user?.email,
        tables: {
          articles: articles.data || [],
          announcements: announcements.data || [],
          events: events.data || [],
          gallery: gallery.data || [],
          videos: videos.data || [],
          categories: categories.data || [],
          profiles: profiles.data || [],
        },
      };

      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `binary-bulletin-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);

      await logActivity({
        action: "Downloaded full publication JSON backup",
        userId: user?.id,
        userName: profile?.full_name,
        userRole: role,
      });
      showToast("success", "Database JSON backup downloaded.");
    } catch (err) {
      showToast("error", err.message || "Backup export failed.");
    } finally {
      setExportingBackup(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
            toast.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          {toast.text}
        </div>
      )}

      {/* Unified Newsroom Header */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            System &bull; Governance &amp; Configuration
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1">
            Settings &amp; Backups
          </h1>
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Manage your editorial profile, security credentials, publication branding, and database backups.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
            tab === "profile"
              ? "border-[#7A1324] text-[#7A1324] bg-white"
              : "border-transparent text-gray-500 hover:text-[#20232A]"
          }`}
        >
          <User className="w-3.5 h-3.5" />
          My Profile &amp; Security
        </button>

        {canManageSettings && (
          <button
            type="button"
            onClick={() => setTab("system")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
              tab === "system"
                ? "border-[#7A1324] text-[#7A1324] bg-white"
                : "border-transparent text-gray-500 hover:text-[#20232A]"
            }`}
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            Publication &amp; Backups
          </button>
        )}
      </div>

      {tab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: PROFILE OVERVIEW & ROLE PERMISSIONS */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden">
              <div className="bg-[#7A1324] px-5 py-4 text-white flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em]">
                  Newsroom Identity
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-white text-[#7A1324]">
                  {profile?.is_active !== false ? "Active" : "Inactive"}
                </span>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center gap-4">
                  {profileForm.avatar_url ? (
                    <SmartImage
                      src={profileForm.avatar_url}
                      alt={profileForm.full_name || "Avatar"}
                      mode="avatar"
                      fit="cover"
                      containerClassName="w-18 h-18 border-2 border-[#20232A] shrink-0"
                      fallbackLabel=""
                    />
                  ) : (
                    <div className="w-18 h-18 bg-[#20232A] text-white font-serif font-black text-2xl flex items-center justify-center shrink-0">
                      {(profileForm.full_name || user?.email || "U").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="font-serif font-black text-xl text-[#20232A] truncate">
                      {profileForm.full_name || user?.email?.split("@")[0] || "Staff Member"}
                    </h3>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#7A1324] flex items-center gap-1 mt-0.5">
                      <Shield className="w-3.5 h-3.5 shrink-0" /> {role}
                    </p>
                    <p className="text-xs text-gray-500 truncate mt-0.5">{user?.email}</p>
                  </div>
                </div>

                {profileForm.bio && (
                  <p className="text-xs font-serif italic text-gray-700 bg-[#F5F3EF] p-3 border-l-4 border-[#7A1324]">
                    {profileForm.bio}
                  </p>
                )}

                <div className="divide-y divide-gray-200 text-xs pt-2 border-t border-gray-200">
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-gray-500 font-semibold">Role Authority</span>
                    <span className="text-right text-[#20232A] font-medium max-w-[60%]">
                      {ROLE_DESCRIPTIONS[role] || "Editorial contributor"}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-gray-500 font-semibold">Assigned Section</span>
                    <span className="text-[#20232A] font-bold">
                      {profile?.assigned_section || "All / Unassigned"}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-gray-500 font-semibold">Last Sign-In</span>
                    <span className="text-[#20232A]">
                      {user?.last_sign_in_at ? formatDate(user.last_sign_in_at) : "Current Session"}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-gray-500 font-semibold">Account ID</span>
                    <span className="font-mono text-[11px] text-gray-500">
                      {user?.id ? `${user.id.slice(0, 8)}...` : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* AUTHORIZED CAPABILITIES */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#20232A] border-b border-gray-200 pb-2">
                Authorized Permissions
              </h3>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                {[
                  { key: "createArticle", label: "Write Articles" },
                  { key: "reviewArticles", label: "Review Submissions" },
                  { key: "publishArticles", label: "Publish Content" },
                  { key: "manageMedia", label: "Manage Media" },
                  { key: "manageCategories", label: "Manage Sections" },
                  { key: "manageUsers", label: "Manage Users" },
                  { key: "manageBoard", label: "Editorial Board" },
                  { key: "manageSettings", label: "System Settings" },
                ].map((perm) => {
                  const allowed = hasPermission(role, perm.key);
                  return (
                    <div
                      key={perm.key}
                      className={`px-2.5 py-1.5 border text-[10px] font-bold uppercase tracking-wider ${
                        allowed
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-gray-50 border-gray-200 text-gray-400"
                      }`}
                    >
                      {allowed ? "✓ " : "— "}
                      {perm.label}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT: EDIT PROFILE + SECURITY CONTROLS */}
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleSaveProfile}
              className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 space-y-5 text-xs"
            >
              <div className="border-b border-gray-200 pb-3">
                <h3 className="font-serif font-black text-lg uppercase text-[#20232A]">
                  Edit Editorial Profile
                </h3>
                <p className="text-xs text-gray-500">
                  Update your public byline name, biography, and staff photograph.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 px-4 py-2 border-2 border-[#20232A] bg-[#F5F3EF] font-bold uppercase tracking-wider text-[#20232A] hover:bg-[#7A1324] hover:text-white hover:border-[#7A1324] transition cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingAvatar ? "Uploading..." : "Upload New Photo"}
                  <input
                    type="file"
                    accept={ACCEPTED_IMAGE_INPUT}
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-gray-500">
                  JPG, PNG, or WebP. Save profile below to apply changes.
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                  Display / Byline Name *
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.full_name}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, full_name: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 border-2 border-gray-300 text-sm focus:border-[#7A1324] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                  Editorial Biography
                </label>
                <textarea
                  rows={3}
                  value={profileForm.bio}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, bio: e.target.value }))
                  }
                  placeholder="Your journalism beat, college department, and editorial role..."
                  className="w-full px-3 py-2.5 border-2 border-gray-300 text-sm focus:border-[#7A1324] outline-none"
                />
              </div>

              <div className="flex justify-end pt-3 border-t border-gray-200">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#7A1324] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#A52A36] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>

            {/* SECURITY & PASSWORD */}
            <form
              onSubmit={handleChangePassword}
              className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-6 space-y-4 text-xs"
            >
              <div className="border-b border-gray-200 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif font-black text-lg uppercase text-[#20232A] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#7A1324]" /> Account Security &amp; Password
                  </h3>
                  <p className="text-xs text-gray-500">
                    Update your password directly or request a reset link via email.
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold uppercase">
                  Authenticated Session
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={passwordForm.newPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                    }
                    placeholder="Minimum 8 characters"
                    className="w-full px-3 py-2.5 border-2 border-gray-300 text-sm focus:border-[#7A1324] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#20232A] mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={passwordForm.confirmPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                    }
                    placeholder="Re-enter new password"
                    className="w-full px-3 py-2.5 border-2 border-gray-300 text-sm focus:border-[#7A1324] outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border-2 border-[#20232A] text-[#20232A] text-xs font-bold uppercase tracking-wider hover:bg-[#F5F3EF]"
                >
                  Send Reset Link to Email
                </button>

                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#20232A] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#7A1324] disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {updatingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === "system" && canManageSettings && (
        <div className="space-y-6 max-w-4xl">
          {!siteTableReady && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs text-amber-900 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="font-bold">
                  Run SQL Migration for Persistent System Settings
                </p>
                <p>
                  Execute{" "}
                  <code>client/supabase/migrations/001_editorial_cms_upgrade.sql</code>{" "}
                  to store system settings in <code>site_settings</code>. Backup
                  export below already works immediately.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSaveSystem} className="space-y-5 text-xs">
            {/* Publication Identity & Branding */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5 space-y-3.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-900">
                Publication Identity &amp; Branding
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Publication Name
                  </label>
                  <input
                    type="text"
                    value={systemForm.publication_name}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        publication_name: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Institution Name
                  </label>
                  <input
                    type="text"
                    value={systemForm.institution_name}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        institution_name: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={systemForm.publication_tagline}
                  onChange={(e) =>
                    setSystemForm((p) => ({
                      ...p,
                      publication_tagline: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Primary Color
                  </label>
                  <input
                    type="text"
                    value={systemForm.primary_color}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        primary_color: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Accent Color
                  </label>
                  <input
                    type="text"
                    value={systemForm.accent_color}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        accent_color: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Timezone
                  </label>
                  <input
                    type="text"
                    value={systemForm.timezone}
                    onChange={(e) =>
                      setSystemForm((p) => ({ ...p, timezone: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Workflow, Comments & SEO Policies */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5 space-y-3.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-900">
                Editorial Policy, Moderation &amp; SEO
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Default New Article Status
                  </label>
                  <select
                    value={systemForm.default_article_status}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        default_article_status: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="pending_review">Submitted for Review</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Comment Moderation Policy
                  </label>
                  <select
                    value={systemForm.comment_moderation}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        comment_moderation: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="pre_moderate">
                      Pre-moderate (Require Approval)
                    </option>
                    <option value="auto_approve">
                      Auto-approve (Post-moderate)
                    </option>
                    <option value="disabled">Disable Reader Comments</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Default Site SEO Title
                </label>
                <input
                  type="text"
                  value={systemForm.seo_title || ""}
                  onChange={(e) =>
                    setSystemForm((p) => ({ ...p, seo_title: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Default Site SEO Description
                </label>
                <textarea
                  rows={2}
                  value={systemForm.seo_description || ""}
                  onChange={(e) =>
                    setSystemForm((p) => ({
                      ...p,
                      seo_description: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(systemForm.allow_public_registration)}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        allow_public_registration: e.target.checked,
                      }))
                    }
                  />
                  Allow Contributor Self-Registration
                </label>

                <label className="flex items-center gap-2 font-semibold text-red-700">
                  <input
                    type="checkbox"
                    checked={Boolean(systemForm.maintenance_mode)}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        maintenance_mode: e.target.checked,
                      }))
                    }
                  />
                  Enable Public Maintenance Banner
                </label>
              </div>

              {systemForm.maintenance_mode && (
                <input
                  type="text"
                  value={systemForm.maintenance_message || ""}
                  onChange={(e) =>
                    setSystemForm((p) => ({
                      ...p,
                      maintenance_message: e.target.value,
                    }))
                  }
                  placeholder="Maintenance message shown to public visitors..."
                  className="w-full px-3 py-2 border border-red-200 rounded-lg bg-red-50"
                />
              )}
            </div>

            {/* Legal & Backup */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-5 space-y-3.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-900">
                Governance &amp; Database Backup
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Privacy Policy Summary
                  </label>
                  <textarea
                    rows={3}
                    value={systemForm.privacy_policy || ""}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        privacy_policy: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Terms of Publication Use
                  </label>
                  <textarea
                    rows={3}
                    value={systemForm.terms_of_use || ""}
                    onChange={(e) =>
                      setSystemForm((p) => ({
                        ...p,
                        terms_of_use: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={exportingBackup}
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingBackup
                    ? "Exporting Snapshot..."
                    : "Export Full Publication Backup (JSON)"}
                </button>

                <button
                  type="submit"
                  disabled={saving || !siteTableReady}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#7A1324] text-white font-bold hover:bg-[#A52A36] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Saving..." : "Save System Settings"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
