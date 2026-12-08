import React, { useEffect } from "react";
import { Edit3, ExternalLink, Globe, X } from "lucide-react";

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
 * Shared centered glassmorphic Broadsheet Preview modal
 * replicating the public ArticleView ("Read Full Article") 8/4 reading layout.
 */
export default function AdminPreviewModal({
  isOpen,
  onClose,
  item = null,
  previewLabel,
  title,
  subtitle,
  category,
  author,
  dateLabel,
  body,
  imageUrl,
  imageAlt,
  imageCaption,
  imageCredit,
  videoEmbed,
  metadata = [],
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
    subtitle ??
    item?.subheadline ??
    item?.subtitle ??
    item?.summary ??
    item?.excerpt ??
    "";
  const resolvedCategory =
    category || item?.category || item?.section || item?.priority || "EDITORIAL";
  const resolvedAuthor =
    author ||
    item?.author_name ||
    item?.organizer ||
    item?.issuing_office ||
    "Editorial Staff";
  const resolvedDate =
    dateLabel ||
    item?.event_date ||
    item?.effective_date ||
    (item?.published_at || item?.created_at
      ? new Date(item.published_at || item.created_at).toLocaleDateString(
          "en-US",
          { month: "short", day: "numeric", year: "numeric" }
        )
      : new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }));
  const resolvedBody =
    body ??
    item?.content ??
    item?.description ??
    item?.message ??
    item?.bio ??
    "";
  const resolvedImg = resolvePreviewImage(item, imageUrl);
  const hasVisual = Boolean(videoEmbed || resolvedImg);
  const hasHtml = /<[a-z][\s\S]*>/i.test(resolvedBody || "");

  const headerContextLabel =
    previewLabel ||
    `${String(resolvedCategory).split("•")[0].trim().toUpperCase()} PREVIEW`;

  const isEventPreview = headerContextLabel.includes("EVENT");
  const sidebarHeading = isEventPreview ? "EVENT LOGISTICS" : "PUBLICATION DETAILS";

  const plainParagraphs = !hasHtml
    ? (resolvedBody || "")
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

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

        {/* Sticky Space Mono Top Bar (No Truncated Headlines) */}
        <div className="relative shrink-0 px-6 py-3.5 border-b border-[#E2E8F0]/70 dark:border-white/10 bg-white/60 dark:bg-[#18181B]/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              {isUnsaved
                ? "LIVE EDITORIAL PREVIEW • UNSAVED DRAFT"
                : "LIVE EDITORIAL PREVIEW • PUBLIC BROADSHEET VIEW"}
            </span>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
              {headerContextLabel}
            </span>
            {publicUrl && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 hover:underline shrink-0"
              >
                PUBLIC LINK <ExternalLink className="w-3 h-3" />
              </a>
            )}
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

        {/* Unified Warm-Paper Broadsheet Canvas */}
        <div className="relative flex-1 overflow-y-auto bg-[#FAF9F6] dark:bg-[#141416] p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Main Broadsheet Story Column (lg:col-span-8 — Natural Top-to-Bottom Newspaper Flow) */}
            <article className="lg:col-span-8 space-y-6">
              {/* 1. Category Eyebrow + Full Untruncated Playfair Display Headline */}
              <header className="space-y-3">
                <span className="block font-mono text-[11px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400">
                  {resolvedCategory}
                </span>

                <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-[1.15] tracking-tight text-[#1A1A1A] dark:text-white break-words">
                  {resolvedTitle}
                </h1>

                {resolvedSubtitle && (
                  <p className="font-serif italic text-lg text-[#4A4742] dark:text-neutral-400 leading-relaxed">
                    {resolvedSubtitle}
                  </p>
                )}

                {/* Byline & Dateline Strip */}
                <div className="border-y border-[#E5E2DC] dark:border-white/10 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-neutral-400">
                  <span>
                    BY{" "}
                    <strong className="text-[#1A1A1A] dark:text-white">
                      {resolvedAuthor}
                    </strong>
                  </span>
                  <span>&bull;</span>
                  <span>{resolvedDate}</span>
                </div>
              </header>

              {/* 2. Featured Poster / Cover Image (aspect-[4/3] + object-contain) */}
              {hasVisual && (
                <figure className="space-y-2">
                  <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#18181B] border border-[#E5E2DC] dark:border-white/10 rounded-xl p-3 overflow-hidden flex items-center justify-center">
                    {videoEmbed ? (
                      videoEmbed
                    ) : (
                      <img
                        src={resolvedImg}
                        alt={imageAlt || resolvedTitle}
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>
                  <figcaption className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-neutral-400 break-words">
                    FIG. 01 —{" "}
                    {imageCaption ||
                      (isEventPreview
                        ? "OFFICIAL EVENT POSTER"
                        : "FEATURED MEDIA")}
                    {imageCredit ? ` • ${imageCredit}` : ""}
                  </figcaption>
                </figure>
              )}

              {/* 3. Complete, Unbroken Story Body with Editorial Drop-Cap */}
              <div className="font-sans text-[16px] leading-[1.8] text-[#1A1A1A] dark:text-neutral-200 space-y-5">
                {children ? (
                  children
                ) : hasHtml ? (
                  <div
                    className="prose prose-sm max-w-none text-[#1A1A1A] dark:text-neutral-200 space-y-5 [&>p]:mb-5 [&>p:first-of-type]:first-letter:float-left [&>p:first-of-type]:first-letter:font-serif [&>p:first-of-type]:first-letter:text-5xl [&>p:first-of-type]:first-letter:font-bold [&>p:first-of-type]:first-letter:text-[#7A1324] [&>p:first-of-type]:first-letter:mr-3 [&>p:first-of-type]:first-letter:leading-none [&>blockquote]:border-l-4 [&>blockquote]:border-[#7A1324] [&>blockquote]:pl-4 [&>blockquote]:italic [&>blockquote]:font-serif [&>ul]:list-disc [&>ul]:pl-5 [&>ol]:list-decimal [&>ol]:pl-5"
                    dangerouslySetInnerHTML={{ __html: resolvedBody }}
                  />
                ) : plainParagraphs.length > 0 ? (
                  plainParagraphs.map((para, idx) => (
                    <p
                      key={idx}
                      className={
                        idx === 0
                          ? "first-letter:float-left first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:text-[#7A1324] first-letter:mr-3 first-letter:leading-none"
                          : ""
                      }
                    >
                      {para}
                    </p>
                  ))
                ) : (
                  <p className="italic text-neutral-400">
                    No body content provided yet.
                  </p>
                )}
              </div>
            </article>

            {/* Sticky Editorial Sidebar Rail (lg:col-span-4) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-0 self-start space-y-5">
              {/* Event / Publication Details Card */}
              <div className="bg-white/80 dark:bg-[#18181B]/80 border border-[#E5E2DC] dark:border-white/10 rounded-xl p-5 space-y-4">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400 border-b border-[#E5E2DC] dark:border-white/10 pb-2.5">
                  {sidebarHeading}
                </h3>

                {metadata && metadata.length > 0 ? (
                  <div className="space-y-3 font-mono text-[11px] uppercase tracking-wider">
                    {metadata.map((m, idx) => (
                      <div
                        key={idx}
                        className="pb-2.5 border-b border-[#E5E2DC]/60 dark:border-white/5 last:border-b-0 last:pb-0"
                      >
                        <span className="block text-[9px] text-neutral-400 mb-0.5">
                          {m.label}
                        </span>
                        <span
                          className={`font-bold break-words whitespace-normal block leading-relaxed ${
                            m.highlight
                              ? "text-[#7A1324] dark:text-rose-400"
                              : "text-[#1A1A1A] dark:text-neutral-200"
                          }`}
                        >
                          {m.value || "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="font-mono text-[10px] uppercase text-neutral-400">
                    No additional metadata recorded.
                  </p>
                )}

                {actionFooter && (
                  <div className="pt-2 border-t border-[#E5E2DC] dark:border-white/10">
                    {actionFooter}
                  </div>
                )}
              </div>

              {/* Editorial Note / Share Preview Box */}
              <div className="bg-white/60 dark:bg-[#18181B]/60 border border-[#E5E2DC] dark:border-white/10 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                  <Globe size={13} className="text-[#7A1324]" />
                  BROADSHEET RENDER CHECK
                </div>
                <p className="font-mono text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                  {isUnsaved
                    ? "Rendering live unsaved editor state. Publish or save draft to persist changes to the live campus site."
                    : "Matches live public typography, drop-cap lead formatting, and auto-fit aspect-[4/3] media framing."}
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
