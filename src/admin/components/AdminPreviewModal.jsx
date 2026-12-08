import React, { useEffect } from "react";
import { Edit3, ExternalLink, Image as ImageIcon, X } from "lucide-react";

/**
 * Resolves any common image field name across admin records & unsaved form state.
 */
export function resolvePreviewImage(item, explicitUrl) {
  if (explicitUrl) return explicitUrl;
  if (!item) return "";
  return (
    item.cover_image ||
    item.image_url ||
    item.poster_url ||
    item.thumbnail_url ||
    item.avatar_url ||
    item.photo_url ||
    item.file_url ||
    item.url ||
    (Array.isArray(item.images) && item.images.length > 0 ? item.images[0] : "") ||
    ""
  );
}

/**
 * Shared centered glassmorphic two-column Preview modal used across all Admin Panel pages.
 */
export default function AdminPreviewModal({
  isOpen,
  onClose,
  item = null,
  title,
  subtitle,
  category,
  body,
  imageUrl,
  imageAlt,
  imageCaption,
  imageCredit,
  videoEmbed,
  metadata = [],
  leftBrief = null,
  actionFooter = null,
  isUnsaved = false,
  publicUrl,
  onEdit,
  children,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedTitle =
    title || item?.title || item?.name || item?.full_name || "Untitled Preview";
  const resolvedSubtitle =
    subtitle ?? item?.subheadline ?? item?.subtitle ?? item?.summary ?? item?.excerpt ?? "";
  const resolvedCategory =
    category || item?.category || item?.section || item?.priority || "EDITORIAL";
  const resolvedBody =
    body ?? item?.content ?? item?.description ?? item?.message ?? item?.bio ?? "";
  const resolvedImg = resolvePreviewImage(item, imageUrl);
  const hasHtml = /<[a-z][\s\S]*>/i.test(resolvedBody || "");

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
      onClick={() => onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-[#18181B]/85 border border-white/80 dark:border-white/10 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.3)] overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200"
      >
        {/* Subtle top maroon ambient glow */}
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-24 w-72 rounded-full bg-[#7A1324]/15 blur-2xl" />

        {/* Sticky Top Preview Bar */}
        <div className="relative shrink-0 px-6 py-4 border-b border-[#E2E8F0]/70 dark:border-white/10 bg-white/60 dark:bg-[#18181B]/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                {isUnsaved
                  ? "LIVE PREVIEW • UNSAVED DRAFT"
                  : "LIVE PREVIEW • PUBLIC RENDERING"}
              </span>
              {publicUrl && (
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 hover:underline"
                >
                  PUBLIC LINK <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <h2 className="font-serif text-lg sm:text-xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white truncate">
              {resolvedTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-[#7A1324] hover:bg-[#5E0E1B] text-white transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                EDIT ITEM
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose?.()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 hover:text-[#7A1324] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              CLOSE PREVIEW (ESC)
            </button>
          </div>
        </div>

        {/* Balanced Two-Column Body */}
        <div className="relative flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (lg:col-span-5): Auto-Fit Media & Metadata Rail */}
            <div className="lg:col-span-5 space-y-4">
              <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl overflow-hidden flex items-center justify-center">
                {videoEmbed ? (
                  videoEmbed
                ) : resolvedImg ? (
                  <img
                    src={resolvedImg}
                    alt={imageAlt || resolvedTitle}
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <div className="text-center space-y-1.5 text-neutral-400 p-4">
                    <ImageIcon className="w-7 h-7 mx-auto" strokeWidth={1.5} />
                    <span className="block font-mono text-[10px] uppercase tracking-wider">
                      No Visual Attached
                    </span>
                  </div>
                )}
              </div>

              {(imageCaption || imageCredit) && (
                <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  {imageCaption}{" "}
                  {imageCredit && (
                    <strong className="text-neutral-800 dark:text-neutral-200">
                      ({imageCredit})
                    </strong>
                  )}
                </p>
              )}

              {leftBrief && (
                <div className="bg-[#FAF9F6]/90 dark:bg-[#141416]/90 border border-[#E5E2DC] dark:border-white/10 rounded-xl p-4 space-y-3">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                    {leftBrief.eyebrow || "EVENT BRIEF & LOGISTICS"}
                  </span>
                  {leftBrief.paragraph && (
                    <p className="font-sans text-sm leading-[1.7] text-neutral-600 dark:text-neutral-300">
                      {leftBrief.paragraph}
                    </p>
                  )}
                  {metadata && metadata.length > 0 && (
                    <div className="pt-3 border-t border-[#E5E2DC] dark:border-white/10 grid grid-cols-2 gap-3 font-mono text-[10px] uppercase tracking-wider">
                      {metadata.map((m, idx) => (
                        <div key={idx} className={m.fullWidth ? "col-span-2" : ""}>
                          <span className="block text-neutral-400 mb-0.5">
                            {m.label}
                          </span>
                          <span
                            className={`font-bold truncate block ${
                              m.highlight
                                ? "text-[#7A1324] dark:text-rose-400"
                                : "text-neutral-800 dark:text-neutral-200"
                            }`}
                          >
                            {m.value || "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!leftBrief && metadata && metadata.length > 0 && (
                <div className="rounded-xl bg-slate-50/90 dark:bg-neutral-900/70 border border-[#E2E8F0] dark:border-white/10 p-4 grid grid-cols-2 gap-3 font-mono text-[10px] uppercase tracking-wider">
                  {metadata.map((m, idx) => (
                    <div
                      key={idx}
                      className={m.fullWidth ? "col-span-2" : ""}
                    >
                      <span className="block text-neutral-400 mb-0.5">
                        {m.label}
                      </span>
                      <span
                        className={`font-bold truncate block ${
                          m.highlight
                            ? "text-[#7A1324] dark:text-rose-400"
                            : "text-neutral-800 dark:text-neutral-200"
                        }`}
                      >
                        {m.value || "—"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column (lg:col-span-7): Warm Paper Editorial Reading Pane */}
            <div className="lg:col-span-7 bg-[#FAF9F6]/90 dark:bg-[#141416]/90 border border-[#E5E2DC] dark:border-white/10 rounded-xl p-6 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="space-y-2 border-b border-[#E5E2DC] dark:border-white/10 pb-4">
                  <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                    {resolvedCategory}
                  </span>
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold leading-tight text-[#1A1A1A] dark:text-white break-words">
                    {resolvedTitle}
                  </h1>
                  {resolvedSubtitle && (
                    <p className="font-serif italic text-base text-neutral-600 dark:text-neutral-400 leading-snug">
                      {resolvedSubtitle}
                    </p>
                  )}
                </div>

                {children ? (
                  <div className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 space-y-4">
                    {children}
                  </div>
                ) : hasHtml ? (
                  <div
                    className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 prose prose-sm max-w-none space-y-4"
                    dangerouslySetInnerHTML={{ __html: resolvedBody }}
                  />
                ) : (
                  <div className="font-sans text-base leading-[1.75] text-[#1A1A1A] dark:text-neutral-200 whitespace-pre-line space-y-4">
                    {resolvedBody || "No body content provided yet."}
                  </div>
                )}
              </div>

              {actionFooter && (
                <div className="pt-4 border-t border-[#E5E2DC] dark:border-white/10">
                  {actionFooter}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
